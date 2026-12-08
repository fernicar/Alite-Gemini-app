export interface ModelCatalogEntry {
  key: string;
  displayName: string;
  category: 'ship' | 'station' | 'prop';
  /** Target world-space max dimension in SystemView flight units */
  flightScale: number;
  /** Number of rear thruster plumes for spacecraft */
  thrusters: 'none' | 'single' | 'twin' | 'quad';
  /** Default showcase accent tint (hex) */
  accentColor: number;
  /** Base hull metallic tint (hex) */
  hullColor: number;
  /** Encyclopedia lore metadata (optional) */
  manufacturer?: string;
  roleClass?: string;
  description?: string;
}

export const SHIP_FILE_MAPPING: Record<string, string> = {
  // Playable & core ships
  'Adder': 'adder',
  'Viper': 'viper',
  'Viper Mk I': 'viper',
  'Cobra Mk I': 'cobramki',
  'Cobra Mk III': 'cobra_mk_iii',
  'Python': 'python',
  'Constrictor': 'constrictor',
  'The Constrictor': 'constrictor',

  // Classic Elite / Alite NPC & Frontier vessels
  'Sidewinder': 'sidewinder',
  'Krait': 'krait',
  'Mamba': 'mamba',
  'Gecko': 'gecko',
  'Moray Starboat': 'moraystarboat',
  'Asp Mk II': 'aspmkii',
  'Asp Explorer': 'aspmkii',
  'Fer-de-Lance': 'ferdelance',
  'Boa': 'boaclasscruiser',
  'Boa Class Cruiser': 'boaclasscruiser',
  'Anaconda': 'anaconda',
  'Cougar': 'cougar',
  'Wolf Mk II': 'wolfmkii',
  'Orbit Shuttle': 'orbitshuttle',
  'Shuttle': 'orbitshuttle',
  'Transporter': 'transporter',
  'Worm': 'adder',
  'Thargoid': 'thargoid',
  'Thargoid Warship': 'thargoid',
  'Thargon': 'thargon',

  // Additional OXP hulls in assets/plugins/so.oxp/Models
  'Bushmaster': 'bushmaster',
  'Coral': 'coral',
  'Cottonmouth': 'cottonmouth',
  'Dugite': 'dugite',
  'Gopher': 'gopher',
  'Harken': 'harken',
  'Harlequin': 'harlequin',
  'Hognose': 'hognose',
  'Indigo': 'indigo',
  'Lancehead': 'lancehead',
  'Lyre': 'lyre',
  'Mussurana': 'mussurana',
  'Rattlesnake': 'rattlesnake',
  'Rolfs Cobra': 'rolfscobra',
  'Yellowbelly': 'yellowbelly',

  // Stations (covers all StationType enum values in PlanetStationGenerator)
  'Coriolis': 'coriolis',
  'Coriolis Station': 'coriolis',
  'Coriolis Orbital Station': 'coriolis',
  'Commercial Trade Hub': 'coriolis',
  'Mining Outpost': 'coriolis',
  'Military Outpost': 'coriolis',
  'Dodec': 'dodec',
  'Dodecahedron': 'dodec',
  'Dodecahedron Station': 'dodec',
  'Dodecahedron Starport': 'dodec',
  'Orbis Starport': 'dodec',
  'Independent Freeport': 'dodec',
  'Industrial Platform': 'dodec',
  'Icosahedron': 'icosaeder',
  'Icosahedron Station': 'icosaeder',
  'High-Tech Research Station': 'icosaeder',
  'Ocellus Starport': 'icosaeder',

  // Space props & ordnance
  'Cargo Canister': 'cargo_canister',
  'Missile': 'missile',
  'Asteroid': 'asteroid1',
  'Asteroid 1': 'asteroid1',
  'Asteroid 2': 'asteroid2',
  'Escape Capsule': 'escapecapsule',
  'Nav Buoy': 'buoy',
};

export const MODEL_CATALOG: Record<string, ModelCatalogEntry> = {
  adder: {
    key: 'adder',
    displayName: 'Adder',
    category: 'ship',
    flightScale: 13,
    thrusters: 'single',
    accentColor: 0x38bdf8,
    hullColor: 0x8fa8bd,
    manufacturer: 'Outworld Workshops',
    roleClass: 'Light Utility Shuttle',
    description: 'Compact wedge-frame courier prized by prospectors and blockade runners for its low thermal profile.',
  },
  viper: {
    key: 'viper',
    displayName: 'Viper',
    category: 'ship',
    flightScale: 15,
    thrusters: 'twin',
    accentColor: 0x60a5fa,
    hullColor: 0x7b98bf,
    manufacturer: 'Faulcon Manspace',
    roleClass: 'GalCop Interceptor',
    description: 'Standard GalCop Police defense fighter with razor-sharp delta wings and twin high-output thrusters.',
  },
  cobra_mk_iii: {
    key: 'cobra_mk_iii',
    displayName: 'Cobra Mk III',
    category: 'ship',
    flightScale: 18,
    thrusters: 'twin',
    accentColor: 0x22d3ee,
    hullColor: 0x9bb2c7,
    manufacturer: 'Faulcon deLacy',
    roleClass: 'Multi-Purpose Cruiser',
    description: 'The legendary flat-wedge workhorse of all eight galaxies, balancing firepower, speed, and 20t cargo capacity.',
  },
  python: {
    key: 'python',
    displayName: 'Python',
    category: 'ship',
    flightScale: 24,
    thrusters: 'quad',
    accentColor: 0xf59e0b,
    hullColor: 0xb0a189,
    manufacturer: 'Whatt and Pritney',
    roleClass: 'Heavy Armed Freighter',
    description: 'Massive long-hull armed merchant vessel capable of carrying 100 tonnes while shrugging off pirate raids.',
  },
  constrictor: {
    key: 'constrictor',
    displayName: 'Constrictor',
    category: 'ship',
    flightScale: 19,
    thrusters: 'twin',
    accentColor: 0xf43f5e,
    hullColor: 0x9c8b99,
    manufacturer: 'Naval Skunkworks (Classified)',
    roleClass: 'Experimental Strike Prototype',
    description: 'Stolen top-secret naval interceptor fitted with reinforced military shields and high-energy forward mounts.',
  },
  sidewinder: {
    key: 'sidewinder',
    displayName: 'Sidewinder',
    category: 'ship',
    flightScale: 13,
    thrusters: 'twin',
    accentColor: 0xf97316,
    hullColor: 0x9e958e,
    manufacturer: 'Faulcon Manspace',
    roleClass: 'Light Scout Fighter',
    description: 'Nimble wide-wing scout often operated by frontier raiders and independent bounty hunters.',
  },
  krait: {
    key: 'krait',
    displayName: 'Krait',
    category: 'ship',
    flightScale: 16,
    thrusters: 'twin',
    accentColor: 0xef4444,
    hullColor: 0x968582,
    manufacturer: 'Faulcon deLacy',
    roleClass: 'Assault Fighter',
    description: 'Aggressive single-pilot raider with wide swept flank fins and twin dorsal engine bays.',
  },
  mamba: {
    key: 'mamba',
    displayName: 'Mamba',
    category: 'ship',
    flightScale: 15,
    thrusters: 'twin',
    accentColor: 0xeab308,
    hullColor: 0xa69b78,
    manufacturer: 'Reorte Shipyards',
    roleClass: 'Racing Interceptor',
    description: 'Sleek high-velocity dagger hull originally designed for orbital racing before being militarized by pirates.',
  },
  ferdelance: {
    key: 'ferdelance',
    displayName: 'Fer-de-Lance',
    category: 'ship',
    flightScale: 20,
    thrusters: 'twin',
    accentColor: 0x38bdf8,
    hullColor: 0xb5c0cc,
    manufacturer: 'Zorgon Petterson Group',
    roleClass: 'Luxury Bounty Hunter',
    description: 'Prestigious spearhead hull combining executive comfort with military-grade shields and heavy armaments.',
  },
  aspmkii: {
    key: 'aspmkii',
    displayName: 'Asp Mk II',
    category: 'ship',
    flightScale: 18,
    thrusters: 'twin',
    accentColor: 0x34d399,
    hullColor: 0x8ea69a,
    manufacturer: 'GalCop Naval Yards',
    roleClass: 'Military Reconnaissance',
    description: 'Broad pentagonal hull prized by naval scouts and veteran privateers for durability and long-range endurance.',
  },
  anaconda: {
    key: 'anaconda',
    displayName: 'Anaconda',
    category: 'ship',
    flightScale: 28,
    thrusters: 'quad',
    accentColor: 0xfb923c,
    hullColor: 0x99a3ad,
    manufacturer: 'Rimon & Krait Heavy Yards',
    roleClass: 'Super-Heavy Bulk Hauler',
    description: 'Colossal deep-space freighter carrying entire planetary convoys in a single armored superstructure.',
  },
  boaclasscruiser: {
    key: 'boaclasscruiser',
    displayName: 'Boa Class Cruiser',
    category: 'ship',
    flightScale: 26,
    thrusters: 'quad',
    accentColor: 0x60a5fa,
    hullColor: 0x96a6b8,
    manufacturer: 'Whatt and Pritney',
    roleClass: 'Heavy Merchant Cruiser',
    description: 'Successor to the Python with higher speed, heavier armor, and expanded cargo bays.',
  },
  cobramki: {
    key: 'cobramki',
    displayName: 'Cobra Mk I',
    category: 'ship',
    flightScale: 16,
    thrusters: 'single',
    accentColor: 0x2dd4bf,
    hullColor: 0x8c9fad,
    manufacturer: 'Paynou, Prossett & Salem',
    roleClass: 'Light Trader',
    description: 'Older predecessor to the Cobra Mk III, still common along outer frontier trade lanes.',
  },
  gecko: {
    key: 'gecko',
    displayName: 'Gecko',
    category: 'ship',
    flightScale: 14,
    thrusters: 'twin',
    accentColor: 0xa3e635,
    hullColor: 0x8f9c88,
    manufacturer: 'Ace & Faber',
    roleClass: 'Raider Fighter',
    description: 'Fast, lightly armored raider favored by pirate wolfpacks.',
  },
  moraystarboat: {
    key: 'moraystarboat',
    displayName: 'Moray Starboat',
    category: 'ship',
    flightScale: 17,
    thrusters: 'twin',
    accentColor: 0x22d3ee,
    hullColor: 0x7ba1ad,
    manufacturer: 'Marine Trench Co.',
    roleClass: 'Amphibious Explorer',
    description: 'Pressure-sealed vessel engineered to operate seamlessly across both vacuum and oceanic worlds.',
  },
  wolfmkii: {
    key: 'wolfmkii',
    displayName: 'Wolf Mk II',
    category: 'ship',
    flightScale: 17,
    thrusters: 'twin',
    accentColor: 0xc084fc,
    hullColor: 0x9892ab,
    manufacturer: 'Lave Orbital Works',
    roleClass: 'Heavy Interceptor',
    description: 'Compact twin-boom heavy fighter built for close-quarters escort duty.',
  },
  cougar: {
    key: 'cougar',
    displayName: 'Cougar',
    category: 'ship',
    flightScale: 19,
    thrusters: 'twin',
    accentColor: 0xa855f7,
    hullColor: 0x6b6f85,
    manufacturer: 'Classified',
    roleClass: 'Stealth Raider',
    description: 'Rare cloaking-capable interceptor sighted only in deep frontier anomalies.',
  },
  thargoid: {
    key: 'thargoid',
    displayName: 'Thargoid Warship',
    category: 'ship',
    flightScale: 24,
    thrusters: 'none',
    accentColor: 0x4ade80,
    hullColor: 0x5c8566,
    manufacturer: 'Unknown (Extra-Galactic)',
    roleClass: 'Alien Dreadnought',
    description: 'Octagonal biomechanical warship of unknown origin capable of deploying swarms of autonomous Thargon drones.',
  },
  thargon: {
    key: 'thargon',
    displayName: 'Thargon Drone',
    category: 'ship',
    flightScale: 9,
    thrusters: 'none',
    accentColor: 0x4ade80,
    hullColor: 0x638c6e,
    manufacturer: 'Unknown (Extra-Galactic)',
    roleClass: 'Remote Combat Drone',
    description: 'Unmanned octagonal drone remotely linked to a Thargoid mothership.',
  },
  coriolis: {
    key: 'coriolis',
    displayName: 'Coriolis Station',
    category: 'station',
    flightScale: 45,
    thrusters: 'none',
    accentColor: 0x38bdf8,
    hullColor: 0x9aa8b8,
    manufacturer: 'GalCop Orbital Engineering',
    roleClass: 'Cuboctahedral Starport',
    description: 'Standard rotating cuboctahedral orbital starport providing docking bays, markets, and shipyards across all galaxies.',
  },
  dodec: {
    key: 'dodec',
    displayName: 'Dodecahedron Station',
    category: 'station',
    flightScale: 48,
    thrusters: 'none',
    accentColor: 0x22d3ee,
    hullColor: 0xa5b4c4,
    manufacturer: 'GalCop High-Tech Directorate',
    roleClass: 'Advanced Orbital Starport',
    description: 'Twelve-sided high-capacity starport deployed above wealthy high-tech and industrial worlds.',
  },
  icosaeder: {
    key: 'icosaeder',
    displayName: 'Icosahedron Station',
    category: 'station',
    flightScale: 50,
    thrusters: 'none',
    accentColor: 0x818cf8,
    hullColor: 0xb0bdd0,
    manufacturer: 'GalCop Advanced Megastructures',
    roleClass: 'Elite Orbital Hub',
    description: 'Twenty-faceted modern orbital hub engineered for maximum rotational stability and traffic throughput.',
  },
  cargo_canister: {
    key: 'cargo_canister',
    displayName: 'Cargo Canister',
    category: 'prop',
    flightScale: 8,
    thrusters: 'none',
    accentColor: 0xf59e0b,
    hullColor: 0xb59c6c,
  },
  missile: {
    key: 'missile',
    displayName: 'Homing Missile',
    category: 'prop',
    flightScale: 8,
    thrusters: 'single',
    accentColor: 0xef4444,
    hullColor: 0xc2c8d1,
  },
  asteroid1: {
    key: 'asteroid1',
    displayName: 'Asteroid',
    category: 'prop',
    flightScale: 18,
    thrusters: 'none',
    accentColor: 0x94a3b8,
    hullColor: 0x7d766e,
  },
  escapecapsule: {
    key: 'escapecapsule',
    displayName: 'Escape Capsule',
    category: 'prop',
    flightScale: 9,
    thrusters: 'single',
    accentColor: 0xf97316,
    hullColor: 0xd4a373,
  },
  buoy: {
    key: 'buoy',
    displayName: 'Nav Buoy',
    category: 'prop',
    flightScale: 10,
    thrusters: 'none',
    accentColor: 0x38bdf8,
    hullColor: 0x94a3b8,
  },
};

/** Ordered list of iconic hulls shown in the Commander Galactic Library */
export const LIBRARY_RECOGNITION_KEYS = [
  'adder',
  'viper',
  'cobra_mk_iii',
  'python',
  'constrictor',
  'sidewinder',
  'krait',
  'mamba',
  'aspmkii',
  'ferdelance',
  'boaclasscruiser',
  'anaconda',
  'thargoid',
  'coriolis',
  'dodec',
  'icosaeder',
] as const;

export const resolveModelKey = (typeOrKey: string): string => {
  if (!typeOrKey) return 'cobra_mk_iii';

  const direct = SHIP_FILE_MAPPING[typeOrKey];
  if (direct) return direct;

  const trimmed = typeOrKey.trim();
  const lower = trimmed.toLowerCase();

  // Case-insensitive match against mapping keys
  for (const [label, key] of Object.entries(SHIP_FILE_MAPPING)) {
    if (label.toLowerCase() === lower) return key;
  }

  // Strip extension and normalize spaces/hyphens -> check direct model key
  const normalized = lower
    .replace(/\.dat(\.txt)?$/, '')
    .replace(/[\s-]+/g, '_');

  if (MODEL_CATALOG[normalized]) return normalized;

  // Compact match (e.g. "aspmkii", "ferdelance", "boaclasscruiser")
  const compact = normalized.replace(/_/g, '');
  if (MODEL_CATALOG[compact]) return compact;

  return normalized;
};

export const getModelCatalogEntry = (typeOrKey: string): ModelCatalogEntry => {
  const key = resolveModelKey(typeOrKey);
  if (MODEL_CATALOG[key]) return MODEL_CATALOG[key];

  return {
    key,
    displayName: typeOrKey,
    category: 'ship',
    flightScale: 16,
    thrusters: 'twin',
    accentColor: 0x38bdf8,
    hullColor: 0x94a3b8,
  };
};

export const resolveStationModelKey = (
  stationType: string
): 'coriolis' | 'dodec' | 'icosaeder' => {
  const mapped = resolveModelKey(stationType);
  if (mapped === 'coriolis' || mapped === 'dodec' || mapped === 'icosaeder') {
    return mapped;
  }
  const lower = (stationType || '').toLowerCase();
  if (lower.includes('dodec') || lower.includes('orbis') || lower.includes('freeport')) {
    return 'dodec';
  }
  if (lower.includes('icosa') || lower.includes('research') || lower.includes('ocellus')) {
    return 'icosaeder';
  }
  return 'coriolis';
};

export const getShipFilename = (type: string): string => {
  return `${resolveModelKey(type)}.dat.txt`;
};
