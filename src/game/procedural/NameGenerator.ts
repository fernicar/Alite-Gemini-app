/**
 * Procedural Name Generation System
 * Ported from read-only-backup/src/game/procedural/NameGenerator.txt
 */

import { NameRandom } from './SeededRandomGenerator';

const SPECIAL_SYSTEM_NAMES_G1: readonly string[] = [
  'Lave', 'Diso', 'Leesti', 'Zaonce', 'Riedquat', 'Orerve',
  'Tionisla', 'Reorte', 'Uszaa', 'Orrere', 'Cebe', 'Tianve',
  'Isinor', 'Raxxla', 'Sirius', 'Solari'
];

export class NameGenerator {
  private nameRandom: NameRandom;

  constructor(seed: number | string) {
    this.nameRandom = new NameRandom(seed);
  }

  generateSystemName(galaxyIndex: number, systemIndex: number): string {
    if (galaxyIndex === 0 && systemIndex === 7) return 'Lave';
    const specialIndices = [7, 17, 30, 45, 62, 80, 99, 119, 140, 162, 185, 209, 234, 250, 255];
    const specialPos = specialIndices.indexOf(systemIndex);
    if (galaxyIndex === 0 && specialPos >= 0 && specialPos < SPECIAL_SYSTEM_NAMES_G1.length) {
      return SPECIAL_SYSTEM_NAMES_G1[specialPos];
    }

    const seed = (galaxyIndex * 256 + systemIndex) * 0x41C64E6D + 0x3039;
    const generator = new NameRandom(seed);
    const syllableCount = generator.nextInt(2, 4);
    let name = '';

    for (let i = 0; i < syllableCount; i++) {
      if (i === 0) {
        name += generator.weightedChoice([
          { item: 'Ar', weight: 1.5 }, { item: 'Be', weight: 1.5 }, { item: 'Ce', weight: 1.2 },
          { item: 'Di', weight: 1.2 }, { item: 'Er', weight: 1.0 }, { item: 'Fa', weight: 1.0 },
          { item: 'Le', weight: 1.5 }, { item: 'Ma', weight: 1.5 }, { item: 'Na', weight: 1.2 },
          { item: 'Or', weight: 1.3 }, { item: 'Pa', weight: 1.2 }, { item: 'Re', weight: 1.0 },
          { item: 'Sa', weight: 1.0 }, { item: 'Ta', weight: 1.2 }, { item: 'Ve', weight: 1.0 },
          { item: 'Za', weight: 1.2 }
        ]);
      } else if (i === syllableCount - 1) {
        name += generator.weightedChoice([
          { item: 'a', weight: 2.0 }, { item: 'e', weight: 2.0 }, { item: 'i', weight: 1.5 },
          { item: 'o', weight: 1.5 }, { item: 'u', weight: 1.0 }, { item: 'al', weight: 1.5 },
          { item: 'er', weight: 1.5 }, { item: 'on', weight: 1.5 }, { item: 'us', weight: 1.2 },
          { item: 'is', weight: 1.2 }, { item: 'at', weight: 1.1 }
        ]);
      } else {
        name += generator.choice(NameRandom.SYLLABLES);
      }
    }

    name = name.replace(/([a-zA-Z])\1+/g, '$1');
    name = name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
    return name;
  }

  generateFactionName(systemName: string, government: string): string {
    const generator = new NameRandom(`${systemName}_${government}_faction`);
    const prefixesByGov: Record<string, string[]> = {
      Anarchy: ['Outlaw', 'Crimson', 'Rogue', 'Freebooter'],
      Feudal: ['House', 'Dynasty', 'Baron', 'High'],
      Corporate: ['Orbital', 'Galactic', 'Omni', 'Apex'],
      Democracy: ['Free', 'Civic', 'United', 'Liberty'],
      Alliance: ['Allied', 'Federal', 'Star', 'Commonwealth'],
    };
    const suffixes = ['Syndicate', 'Consortium', 'Council', 'Coalition', 'Guild', 'Directorate', 'Cartel', 'Assembly'];
    const prefix = generator.choice(prefixesByGov[government] || ['Independent']);
    const suffix = generator.choice(suffixes);
    return `${prefix} ${systemName} ${suffix}`;
  }

  generateStationName(systemName: string, government: string): string {
    const generator = new NameRandom(`${systemName}_${government}_station`);
    const prefixesByGov: Record<string, string[]> = {
      Corporate: ['Corporate', 'Commercial', 'Trade', 'Exchange'],
      Democracy: ['Civic', 'Liberty', 'Public', 'Gateway'],
      Anarchy: ['Smuggler', 'Shadow', 'Outpost', 'Rust'],
      Feudal: ['Royal', 'Citadel', 'Keep', 'Crown'],
      Alliance: ['Starport', 'Federal', 'Orbital', 'Bastion'],
    };
    const modifiers = ['Coriolis', 'Station', 'Orbital', 'Hub', 'Terminal', 'Port'];
    const prefix = generator.choice(prefixesByGov[government] || ['Orbital']);
    return `${systemName} ${prefix} ${generator.choice(modifiers)}`;
  }

  generateTradeRouteName(systemA: string, systemB: string): string {
    const generator = new NameRandom(`${systemA}_${systemB}_route`);
    const descriptors = ['Corridor', 'Run', 'Hyper-Lane', 'Passage', 'Express', 'Conduit', 'Circuit'];
    return `${systemA}–${systemB} ${generator.choice(descriptors)}`;
  }

  generateCommanderName(seed?: string): string {
    const gen = seed ? new NameRandom(seed) : this.nameRandom;
    const first = ['Jameson', 'Vance', 'Kira', 'Marek', 'Lyra', 'Dax', 'Soren', 'Elena', 'Cael', 'Talia'];
    const callsigns = ['"Nova"', '"Viper"', '"Drift"', '"Cipher"', '"Hawk"', '"Ghost"', '"Vector"', '"Blaze"'];
    return `${gen.choice(first)} ${gen.choice(callsigns)}`;
  }
}
