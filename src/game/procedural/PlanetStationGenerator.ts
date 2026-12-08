/**
 * Planet and Station Generation System
 * Ported from read-only-backup/src/game/procedural/PlanetStationGenerator.txt
 */

import { StarSystem } from '../../../types';
import { NameGenerator } from './NameGenerator';
import { SeededRandomGenerator } from './SeededRandomGenerator';

export enum PlanetType {
  ROCKY = 'Rocky',
  DESERT = 'Desert',
  ICE = 'Ice',
  GAS_GIANT = 'Gas Giant',
  OCEAN = 'Ocean',
  FOREST = 'Forest',
  TERRESTRIAL = 'Terrestrial',
  BARREN = 'Barren',
  VOLCANIC = 'Volcanic'
}

export enum AtmosphereType {
  NONE = 'None',
  THIN = 'Thin',
  BREATHABLE = 'Breathable',
  TOXIC = 'Toxic',
  CORROSIVE = 'Corrosive',
  METHANE = 'Methane',
  CARBON_DIOXIDE = 'Carbon Dioxide',
  HELIUM = 'Helium'
}

export enum StationType {
  CORIOLIS_STATION = 'Coriolis Orbital Station',
  DODO_STATION = 'Dodecahedron Starport',
  TRADE_HUB = 'Commercial Trade Hub',
  MINING_OUTPOST = 'Mining Outpost',
  RESEARCH_FACILITY = 'High-Tech Research Station',
  FREEPORT = 'Independent Freeport'
}

export interface StationServices {
  market: boolean;
  shipyard: boolean;
  outfitting: boolean;
  fuel: boolean;
  repairs: boolean;
  rearm: boolean;
  missions: boolean;
  legalOffice: boolean;
  lounge: boolean;
}

export interface PlanetData {
  name: string;
  type: PlanetType;
  radiusKm: number;
  gravityG: number;
  atmosphere: AtmosphereType;
  temperatureC: number;
  orbitalDistanceAU: number;
  hasMoons: boolean;
  moonCount: number;
  resources: string[];
  specialFeatures: string[];
}

export interface StationData {
  id: string;
  name: string;
  type: StationType;
  securityLevel: number; // 0-100
  dockingFee: number;
  fuelPricePerLY: number;
  repairCostPerHull: number;
  missileCost: number;
  services: StationServices;
  faction: string;
  specialFeatures: string[];
}

export interface SystemCelestialProfile {
  starType: string;
  planets: PlanetData[];
  primaryStation: StationData;
}

const STAR_TYPES = [
  'Class G Yellow Dwarf',
  'Class K Orange Dwarf',
  'Class M Red Dwarf',
  'Class F White-Yellow Star',
  'Class A Blue-White Star',
  'Binary Main Sequence'
];

export class PlanetStationGenerator {
  private cache = new Map<string, SystemCelestialProfile>();

  public getSystemProfile(system: StarSystem): SystemCelestialProfile {
    const key = `${system.galaxyIndex ?? 0}:${system.id}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const rand = new SeededRandomGenerator(`sys_profile_${key}_${system.name}`);
    const nameGen = new NameGenerator(`sys_name_${key}`);

    const starType = system.starType || rand.choice(STAR_TYPES);
    const planetCount = rand.nextInt(2, 5);
    const numerals = ['I', 'II', 'III', 'IV', 'V'];
    const planets: PlanetData[] = [];

    for (let i = 0; i < planetCount; i++) {
      const pRand = new SeededRandomGenerator(`planet_${key}_${i}`);
      const type = this.choosePlanetType(pRand, system.economy, i);
      const atmosphere = this.determineAtmosphere(pRand, type);
      const radiusKm = this.calculateRadius(pRand, type);
      const gravityG = Number((radiusKm / 6371 * (type === PlanetType.GAS_GIANT ? 0.35 : 0.95)).toFixed(2));
      const temperatureC = this.calculateTemperature(pRand, type, i);
      const hasMoons = radiusKm > 5500 && pRand.next() < 0.65;
      const moonCount = hasMoons ? pRand.nextInt(1, 5) : 0;

      planets.push({
        name: `${system.name} ${numerals[i]}`,
        type,
        radiusKm,
        gravityG,
        atmosphere,
        temperatureC,
        orbitalDistanceAU: Number((0.4 + i * 0.85 + pRand.next() * 0.5).toFixed(2)),
        hasMoons,
        moonCount,
        resources: this.generateResources(pRand, type),
        specialFeatures: this.generatePlanetFeatures(pRand, type),
      });
    }

    const stationType = this.chooseStationType(system);
    const securityLevel = this.calculateSecurityLevel(system, rand);
    const faction = system.faction || nameGen.generateFactionName(system.name, system.government);
    const stationName = system.stationName || nameGen.generateStationName(system.name, system.government);

    const fuelPricePerLY = Math.max(4, Math.round(14 - system.techLevel * 0.4 + (system.economy === 'Refinery' ? -3 : 0)));
    const repairCostPerHull = Math.max(5, Math.round(18 - system.techLevel * 0.5));
    const missileCost = Math.max(120, Math.round(280 - system.techLevel * 8));
    const dockingFee = system.government === 'Anarchy' ? 0 : system.government === 'Corporate' ? 25 : 10;

    const primaryStation: StationData = {
      id: `station_${key}`,
      name: stationName,
      type: stationType,
      securityLevel,
      dockingFee,
      fuelPricePerLY,
      repairCostPerHull,
      missileCost,
      faction,
      services: {
        market: true,
        shipyard: system.techLevel >= 3,
        outfitting: true,
        fuel: true,
        repairs: true,
        rearm: true,
        missions: true,
        legalOffice: system.government !== 'Anarchy',
        lounge: true,
      },
      specialFeatures: this.generateStationFeatures(rand, system),
    };

    const profile: SystemCelestialProfile = {
      starType,
      planets,
      primaryStation,
    };

    this.cache.set(key, profile);
    return profile;
  }

  private choosePlanetType(rand: SeededRandomGenerator, economy: StarSystem['economy'], orbitIndex: number): PlanetType {
    if (orbitIndex === 0 && rand.next() < 0.45) return PlanetType.VOLCANIC;
    if (orbitIndex >= 3 && rand.next() < 0.55) return rand.choice([PlanetType.GAS_GIANT, PlanetType.ICE]);
    switch (economy) {
      case 'Agricultural':
        return rand.choice([PlanetType.TERRESTRIAL, PlanetType.FOREST, PlanetType.OCEAN]);
      case 'Mining':
        return rand.choice([PlanetType.ROCKY, PlanetType.BARREN, PlanetType.VOLCANIC]);
      case 'Tourism':
        return rand.choice([PlanetType.OCEAN, PlanetType.TERRESTRIAL, PlanetType.FOREST]);
      case 'Refinery':
        return rand.choice([PlanetType.GAS_GIANT, PlanetType.DESERT, PlanetType.ROCKY]);
      default:
        return rand.choice([PlanetType.TERRESTRIAL, PlanetType.ROCKY, PlanetType.DESERT, PlanetType.ICE]);
    }
  }

  private determineAtmosphere(rand: SeededRandomGenerator, type: PlanetType): AtmosphereType {
    switch (type) {
      case PlanetType.TERRESTRIAL:
      case PlanetType.FOREST:
      case PlanetType.OCEAN:
        return AtmosphereType.BREATHABLE;
      case PlanetType.GAS_GIANT:
        return rand.choice([AtmosphereType.HELIUM, AtmosphereType.METHANE]);
      case PlanetType.VOLCANIC:
        return rand.choice([AtmosphereType.TOXIC, AtmosphereType.CORROSIVE]);
      case PlanetType.BARREN:
        return AtmosphereType.NONE;
      default:
        return rand.choice([AtmosphereType.THIN, AtmosphereType.CARBON_DIOXIDE, AtmosphereType.NONE]);
    }
  }

  private calculateRadius(rand: SeededRandomGenerator, type: PlanetType): number {
    if (type === PlanetType.GAS_GIANT) return rand.nextInt(32000, 74000);
    if (type === PlanetType.TERRESTRIAL || type === PlanetType.OCEAN) return rand.nextInt(5400, 8200);
    return rand.nextInt(2400, 6800);
  }

  private calculateTemperature(rand: SeededRandomGenerator, type: PlanetType, orbitIndex: number): number {
    if (type === PlanetType.VOLCANIC) return rand.nextInt(180, 460);
    if (type === PlanetType.ICE) return rand.nextInt(-190, -35);
    if (type === PlanetType.TERRESTRIAL || type === PlanetType.OCEAN || type === PlanetType.FOREST) {
      return rand.nextInt(5, 32);
    }
    return Math.round(120 - orbitIndex * 55 + rand.nextInt(-25, 25));
  }

  private generateResources(rand: SeededRandomGenerator, type: PlanetType): string[] {
    const pools: Record<PlanetType, string[]> = {
      [PlanetType.ROCKY]: ['Iron Ore', 'Titanium', 'Silicates', 'Rare Metals'],
      [PlanetType.DESERT]: ['Silicates', 'Uranium', 'Helium-3', 'Salt Flats'],
      [PlanetType.ICE]: ['Water Ice', 'Deuterium', 'Methane Hydrates'],
      [PlanetType.GAS_GIANT]: ['Hydrogen Fuel', 'Helium-3', 'Exotic Gases'],
      [PlanetType.OCEAN]: ['Marine Organics', 'Heavy Water', 'Kelp Bio-Fuel'],
      [PlanetType.FOREST]: ['Timber', 'Bio-Polymers', 'Medicinal Flora'],
      [PlanetType.TERRESTRIAL]: ['Agricultural Surplus', 'Fresh Water', 'Minerals'],
      [PlanetType.BARREN]: ['Platinum Veins', 'Iron-Nickel', 'Radioactives'],
      [PlanetType.VOLCANIC]: ['Sulfur', 'Geothermal Isotopes', 'Heavy Metals'],
    };
    return rand.sample(pools[type] || ['Minerals'], 2);
  }

  private generatePlanetFeatures(rand: SeededRandomGenerator, type: PlanetType): string[] {
    const features = [
      'Orbital Ring System',
      'Ancient Beacon Ruins',
      'Automated Mining Drones',
      'Orbital Solar Array',
      'Dense Asteroid Belt',
      'Subsurface Oceans',
      'Trade Buoy Network'
    ];
    return rand.next() < 0.6 ? [rand.choice(features)] : [];
  }

  private chooseStationType(system: StarSystem): StationType {
    if (system.government === 'Anarchy') return StationType.FREEPORT;
    if (system.economy === 'High-Tech') return StationType.RESEARCH_FACILITY;
    if (system.economy === 'Mining') return StationType.MINING_OUTPOST;
    if (system.techLevel >= 10) return StationType.DODO_STATION;
    if (system.economy === 'Industrial' || system.government === 'Corporate') return StationType.TRADE_HUB;
    return StationType.CORIOLIS_STATION;
  }

  private calculateSecurityLevel(system: StarSystem, rand: SeededRandomGenerator): number {
    const baseByGov: Record<StarSystem['government'], number> = {
      Anarchy: 12,
      Feudal: 40,
      Corporate: 75,
      Democracy: 68,
      Alliance: 82,
    };
    return Math.max(5, Math.min(98, (baseByGov[system.government] ?? 50) + rand.nextInt(-10, 10)));
  }

  private generateStationFeatures(rand: SeededRandomGenerator, system: StarSystem): string[] {
    const features: string[] = [];
    if (system.techLevel >= 10) features.push('High-Tech Outfitting Bay');
    if (system.economy === 'Refinery') features.push('Discounted Hydrogen Fuel');
    if (system.government === 'Anarchy') features.push('Black Market Access');
    if (system.government === 'Corporate') features.push('Galactic Commodity Exchange');
    if (features.length === 0) features.push(rand.choice(['Automated Repair Gantry', 'GalCop Patrol Base', 'Free Traders Guildhall']));
    return features;
  }
}

export const planetStationGenerator = new PlanetStationGenerator();
