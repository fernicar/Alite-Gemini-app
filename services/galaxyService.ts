/**
 * Authentic Elite (1984) / Alite 8-Galaxy Procedural Generator
 * Uses the classic Bell & Braben 16-bit 3-word Fibonacci PRNG (0x5A4A, 0x0248, 0xB753),
 * digraph name table, byte-rotated galaxy twists, and 2:1 galactic chart projection.
 */

import { StarSystem } from '../types';
import { NameGenerator } from '../src/game/procedural/NameGenerator';

export const GALAXY_WIDTH = 256;
export const GALAXY_HEIGHT = 128; // Authentic Elite 2:1 aspect ratio (rawY 0..255 mapped to 0..127.5)
export const LY_TO_CHART_UNITS = 2.5; // 0.4 LY per chart unit -> 2.5 chart units per LY
export const GALAXY_SYSTEMS = 256;
export const TOTAL_GALAXIES = 8;

export const GALAXY_NAMES: readonly string[] = [
  'Galaxy I — Core Sector (Lave)',
  'Galaxy II — Frontier Expanse',
  'Galaxy III — Rimward Reach',
  'Galaxy IV — Perseus Drift',
  'Galaxy V — Corporate Marches',
  'Galaxy VI — Outer Abyss',
  'Galaxy VII — Thargoid Frontier',
  'Galaxy VIII — Deep Horizon',
];

const ELITE_PAIRS = '..LEXEGEZACEBISOUSESARMAINDIREA.ERATENBERALAVETIEDORQUANTEISRION';

const ELITE_GOV_LABELS = [
  'Anarchy',
  'Feudal',
  'Multi-Government',
  'Dictatorship',
  'Communist',
  'Confederacy',
  'Democracy',
  'Corporate State',
] as const;

const ELITE_ECON_LABELS = [
  'Rich Industrial',
  'Average Industrial',
  'Poor Industrial',
  'Mainly Industrial',
  'Mainly Agricultural',
  'Rich Agricultural',
  'Average Agricultural',
  'Poor Agricultural',
] as const;

const STAR_TYPES: readonly string[] = [
  'Class G Yellow Dwarf',
  'Class K Orange Dwarf',
  'Class M Red Dwarf',
  'Class F White-Yellow Star',
  'Class A Blue-White Star',
  'Binary Star',
];

function rotateByteLeft(byte: number): number {
  return ((byte << 1) & 0xfe) | ((byte >> 7) & 1);
}

function twistGalaxyWord(word: number): number {
  return (rotateByteLeft((word >> 8) & 0xff) << 8) | rotateByteLeft(word & 0xff);
}

function mapEliteGovernment(govCode: number): StarSystem['government'] {
  switch (govCode) {
    case 0:
      return 'Anarchy';
    case 1:
    case 3:
      return 'Feudal';
    case 2:
    case 4:
      return 'Alliance';
    case 5:
    case 6:
      return 'Democracy';
    case 7:
    default:
      return 'Corporate';
  }
}

function mapEliteEconomy(econCode: number, techLevel: number, govCode: number): StarSystem['economy'] {
  switch (econCode) {
    case 0:
      return techLevel >= 11 ? 'High-Tech' : 'Industrial';
    case 1:
      return techLevel >= 12 ? 'High-Tech' : 'Industrial';
    case 2:
      return techLevel <= 8 ? 'Mining' : 'Industrial';
    case 3:
      return 'Refinery';
    case 4:
      return govCode >= 5 ? 'Tourism' : 'Agricultural';
    case 5:
    case 6:
    case 7:
    default:
      return 'Agricultural';
  }
}

function generateEliteGalaxy(galaxyIndex: number): StarSystem[] {
  // Base seed for Galaxy 1 (index 0)
  let w0 = 0x5a4a;
  let w1 = 0x0248;
  let w2 = 0xb753;

  // Twist galaxy seed once per galaxy jump (Galaxies 1..8)
  for (let g = 0; g < galaxyIndex; g++) {
    w0 = twistGalaxyWord(w0);
    w1 = twistGalaxyWord(w1);
    w2 = twistGalaxyWord(w2);
  }

  const tweakSeed = () => {
    const temp = (w0 + w1 + w2) & 0xffff;
    w0 = w1;
    w1 = w2;
    w2 = temp;
  };

  const nameGen = new NameGenerator(`elite_gal_${galaxyIndex}`);
  const systems: StarSystem[] = [];

  for (let i = 0; i < GALAXY_SYSTEMS; i++) {
    const rawX = (w1 >> 8) & 0xff;
    const rawY = (w0 >> 8) & 0xff;
    const govCode = (w1 >> 3) & 7;
    let econCode = (w0 >> 8) & 7;
    if (govCode <= 1) econCode |= 2;

    const techRaw = ((w1 >> 8) & 3) + (econCode ^ 7) + (govCode >> 1) + (govCode & 1);
    const techLevel = Math.max(1, Math.min(15, techRaw + 1));
    const popTenthsBillion = 4 * techRaw + econCode + govCode + 1;
    const population = popTenthsBillion * 100000; // Matches UI display (/ 1_000_000 => e.g. Lave = 2.50M/B scale)
    const starType = STAR_TYPES[(w2 + i) % STAR_TYPES.length];

    // Authentic 3- or 4-digraph name generation (4 tweaks per system)
    const longNameFlag = (w0 & 64) !== 0;
    let rawName = '';
    for (let p = 0; p < 4; p++) {
      const pairIdx = 2 * ((w2 >> 8) & 31);
      tweakSeed();
      if (p < 3 || longNameFlag) {
        rawName += ELITE_PAIRS[pairIdx] + ELITE_PAIRS[pairIdx + 1];
      }
    }

    const cleaned = rawName.replace(/\./g, '');
    const name = cleaned.length > 0 ? cleaned[0] + cleaned.slice(1).toLowerCase() : `Sector ${i}`;

    const government = mapEliteGovernment(govCode);
    const economy = mapEliteEconomy(econCode, techLevel, govCode);
    const faction = nameGen.generateFactionName(name, government);
    const stationName = nameGen.generateStationName(name, government);

    const eliteEconLabel = ELITE_ECON_LABELS[econCode];
    const eliteGovLabel = ELITE_GOV_LABELS[govCode];
    const description =
      galaxyIndex === 0 && i === 7
        ? `Lave is most famous for its vast rain forests and the Laveian tree grub. Classic ${eliteEconLabel.toLowerCase()} world under a ${eliteGovLabel.toLowerCase()} (Chart ${rawX}, ${rawY}).`
        : `${name} is a ${eliteEconLabel.toLowerCase()} system governed by a ${eliteGovLabel.toLowerCase()} (Chart ${rawX}, ${rawY}), administered by ${faction}.`;

    systems.push({
      id: i,
      galaxyIndex,
      name,
      x: rawX,
      y: rawY / 2, // 2:1 Elite galactic chart vertical scale
      economy,
      government,
      description,
      techLevel,
      population,
      starType,
      faction,
      stationName,
    });
  }

  return systems;
}

const galaxyCache = new Map<number, StarSystem[]>();

export const getGalaxy = (galaxyIndex: number = 0): StarSystem[] => {
  const idx = ((galaxyIndex % TOTAL_GALAXIES) + TOTAL_GALAXIES) % TOTAL_GALAXIES;
  const cached = galaxyCache.get(idx);
  if (cached) return cached;
  const generated = generateEliteGalaxy(idx);
  galaxyCache.set(idx, generated);
  return generated;
};

/**
 * Authentic Elite hyperspace distance in light-years:
 * 0.4 * floor(sqrt(dx^2 + (dy_raw / 2)^2))
 * Since system.y is already rawY / 2, hypot(dx, dy) matches the exact chart distance.
 */
export const getDistanceLY = (a: StarSystem, b: StarSystem): number => {
  const distUnits = Math.hypot(b.x - a.x, b.y - a.y);
  return Number((Math.floor(distUnits) * 0.4).toFixed(1));
};