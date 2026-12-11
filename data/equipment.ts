import { EquipmentItem } from '../types';

export const HOMING_MISSILE_ID = '1A_HomingMissile';

export const EQUIPMENT_LIST: EquipmentItem[] = [
    // Weapons (Hardpoints) — canonical colors & tech levels from Alite equipment.plist
    {
        id: '1E_PulseLaser', name: '1E Pulse Laser', category: 'Weapon', class: 1, rating: 'E',
        price: 2500, mass: 2, powerDraw: 0.6, compatibleSlotTypes: ['Hardpoint'],
        minTechLevel: 3,
        description: 'Ingram 1919A4 GalCop pulse laser. Low heat and reliable cadence.',
        stats: { damage: 10, rate: 3, laserColor: 'yellow' }
    },
    {
        id: '1E_BeamLaser', name: '1E Beam Laser', category: 'Weapon', class: 1, rating: 'E',
        price: 7500, mass: 3, powerDraw: 1.2, compatibleSlotTypes: ['Hardpoint'],
        minTechLevel: 4,
        description: 'Ingram M1928A2 continuous beam emitter with improved shield penetration.',
        stats: { damage: 15, rate: 4, laserColor: 'blue' }
    },
    {
        id: '1C_MiningLaser', name: '1C Mining Laser', category: 'Weapon', class: 1, rating: 'C',
        price: 8000, mass: 3, powerDraw: 1.4, compatibleSlotTypes: ['Hardpoint'],
        minTechLevel: 10,
        description: 'Kruger ARM64 Mining Laser. Fragments asteroids into scoopable mineral canisters.',
        stats: { damage: 12, rate: 2.5, isMiningLaser: true, laserColor: 'green' }
    },
    {
        id: '2C_MilitaryLaser', name: '2C Military Laser', category: 'Weapon', class: 2, rating: 'C',
        price: 18500, mass: 5, powerDraw: 2.0, compatibleSlotTypes: ['Hardpoint'],
        minTechLevel: 10,
        description: 'Lance & Ferman LF90 military laser cannon favored by Elite bounty hunters.',
        stats: { damage: 28, rate: 5, laserColor: 'magenta' }
    },

    // Ordnance (Missile Pylons) — EQ_MISSILE from Alite equipment.plist
    {
        id: HOMING_MISSILE_ID, name: 'Homing Missile', category: 'Ordnance', class: 1, rating: 'A',
        price: 300, mass: 1, powerDraw: 0, compatibleSlotTypes: ['MissilePylon'],
        minTechLevel: 1,
        consumable: true,
        description: 'Lance & Ferman 4x4 Homing Missile with 2IL-135 guidance. Lock with Right-Click or [M].',
        stats: { missileDamage: 55 }
    },

    // Core Internals
    {
        id: '2E_PowerPlant', name: '2E Power Plant', category: 'Core', class: 2, rating: 'E',
        price: 2600, mass: 2.5, powerDraw: -9.6, compatibleSlotTypes: ['CoreInternal'],
        minTechLevel: 1,
        description: 'Compact fusion reactor for light starships.',
        stats: { powerGenerated: 9.6 }
    },
    {
        id: '3E_Thrusters', name: '3E Thrusters', category: 'Core', class: 3, rating: 'E',
        price: 8000, mass: 8, powerDraw: 3.0, compatibleSlotTypes: ['CoreInternal'],
        minTechLevel: 1,
        description: 'Standard maneuvering ion drives.',
        stats: {}
    },
    {
        id: '3E_FSD', name: '3E Frame Shift Drive', category: 'Core', class: 3, rating: 'E',
        price: 12000, mass: 5, powerDraw: 0.5, compatibleSlotTypes: ['CoreInternal'],
        minTechLevel: 1,
        description: 'Standard hyperspace drive core.',
        stats: { jumpBoost: 0 }
    },
    {
        id: '3B_FSD', name: '3B Long-Range FSD', category: 'Core', class: 3, rating: 'B',
        price: 24000, mass: 6, powerDraw: 0.8, compatibleSlotTypes: ['CoreInternal'],
        minTechLevel: 8,
        description: 'Enhanced hyperspace coil extending maximum fuel tank capacity by +3 LY.',
        stats: { jumpBoost: 3 }
    },
    {
        id: '4E_PowerPlant', name: '4E Power Plant', category: 'Core', class: 4, rating: 'E',
        price: 26200, mass: 10, powerDraw: -12.8, compatibleSlotTypes: ['CoreInternal'],
        minTechLevel: 1,
        description: 'High-output reactor for multi-role hulls.',
        stats: { powerGenerated: 15 }
    },
    {
        id: '4B_PowerPlant', name: '4B Military Reactor', category: 'Core', class: 4, rating: 'B',
        price: 42000, mass: 11, powerDraw: -22.0, compatibleSlotTypes: ['CoreInternal'],
        minTechLevel: 9,
        description: 'Overclocked naval core supplying rapid weapon recharge reserves.',
        stats: { powerGenerated: 24 }
    },
    {
        id: '3E_ShieldGen', name: '3E Shield Generator', category: 'Core', class: 3, rating: 'E',
        price: 9000, mass: 8, powerDraw: 2.0, compatibleSlotTypes: ['CoreInternal', 'OptionalInternal'],
        minTechLevel: 1,
        description: 'Baseline deflector bubble protecting hull plating.',
        stats: { shieldStrength: 100 }
    },
    {
        id: '4E_ShieldGen', name: '4E Shield Generator', category: 'Core', class: 4, rating: 'E',
        price: 28000, mass: 10, powerDraw: 2.5, compatibleSlotTypes: ['CoreInternal', 'OptionalInternal'],
        minTechLevel: 4,
        description: 'Reinforced deflector array for heavy engagements.',
        stats: { shieldStrength: 140 }
    },
    {
        id: '2A_ExtraEnergyUnit', name: '2A Extra Energy Unit', category: 'Core', class: 2, rating: 'A',
        price: 15000, mass: 4, powerDraw: 0, compatibleSlotTypes: ['CoreInternal', 'OptionalInternal'],
        minTechLevel: 8,
        incompatibleWith: ['4A_NavalShield'],
        description: 'Copper-top auxiliary recharge unit boosting shield & energy bank recovery by 1.8x.',
        stats: { energyRechargeMultiplier: 1.8 }
    },
    {
        id: '4A_NavalShield', name: '4A Naval Energy Unit', category: 'Core', class: 4, rating: 'A',
        price: 55000, mass: 12, powerDraw: 3.2, compatibleSlotTypes: ['CoreInternal', 'OptionalInternal'],
        minTechLevel: 12,
        incompatibleWith: ['2A_ExtraEnergyUnit'],
        description: 'Top-tier naval shield matrix rated for Constrictor encounters with 2.6x energy recharge.',
        stats: { shieldStrength: 210, energyRechargeMultiplier: 2.6 }
    },

    // Utility Mounts — Alite Defensive & Tactical Systems
    {
        id: '1A_ECM', name: '1A E.C.M. System', category: 'Utility', class: 1, rating: 'A',
        price: 6000, mass: 1, powerDraw: 0.4, compatibleSlotTypes: ['UtilityMount'],
        minTechLevel: 2,
        description: 'Electronic Counter-Measures. Press [G] to detonate all incoming missiles in vicinity.',
        stats: { ecmCapable: true }
    },
    {
        id: '1A_EnergyBomb', name: '1A Energy Bomb', category: 'Utility', class: 1, rating: 'A',
        price: 9000, mass: 2, powerDraw: 0, compatibleSlotTypes: ['UtilityMount', 'OptionalInternal'],
        minTechLevel: 7,
        consumable: true,
        description: 'Medusa Pandora single-use tactical weapon. Press [B] to obliterate nearby hostiles, missiles & asteroids.',
        stats: { energyBomb: true }
    },
    {
        id: '1A_RetroRockets', name: '1A Retro Rockets', category: 'Utility', class: 1, rating: 'A',
        price: 80000, mass: 2, powerDraw: 0, compatibleSlotTypes: ['UtilityMount', 'OptionalInternal'],
        minTechLevel: 10,
        consumable: true,
        maxCharges: 4,
        description: 'Xasar Ion reverse thrusters (3-5 bursts). Press [H] to instantly blast backwards out of danger.',
        stats: { retroRockets: true }
    },
    {
        id: '1A_EcmJammer', name: '1A E.C.M. Jammer', category: 'Utility', class: 1, rating: 'A',
        price: 500000, mass: 2, powerDraw: 0.6, compatibleSlotTypes: ['UtilityMount'],
        minTechLevel: 14,
        description: 'Naval prototype jammer preventing enemy E.C.M. broadcasts from destroying your missiles.',
        stats: { ecmJammer: true }
    },
    {
        id: '1A_CloakingDevice', name: '1A Cloaking Device', category: 'Utility', class: 1, rating: 'A',
        price: 500000, mass: 3, powerDraw: 1.5, compatibleSlotTypes: ['UtilityMount', 'OptionalInternal'],
        minTechLevel: 14,
        description: 'Experimental stealth field. Press [K] to cloak from hostile radar & fire (drains energy while active).',
        stats: { cloakingDevice: true }
    },

    // Optional Internals
    {
        id: '1E_CargoRack', name: '1E Cargo Rack', category: 'Optional', class: 1, rating: 'E',
        price: 1000, mass: 2, powerDraw: 0, compatibleSlotTypes: ['OptionalInternal'],
        minTechLevel: 1,
        description: 'Adds +4 tonnes of secured cargo space.',
        stats: { cargoIncrease: 4 }
    },
    {
        id: '2E_CargoRack', name: '2E Cargo Rack', category: 'Optional', class: 2, rating: 'E',
        price: 2200, mass: 4, powerDraw: 0, compatibleSlotTypes: ['OptionalInternal'],
        minTechLevel: 1,
        description: 'Adds +8 tonnes of secured cargo space.',
        stats: { cargoIncrease: 8 }
    },
    {
        id: '2A_LargeCargoBay', name: '2A Large Cargo Bay', category: 'Optional', class: 2, rating: 'A',
        price: 4000, mass: 6, powerDraw: 0, compatibleSlotTypes: ['OptionalInternal'],
        minTechLevel: 1,
        description: 'Mariner Freight Chamber expansion adding +15 tonnes of cargo space (classic Cobra 20t -> 35t).',
        stats: { cargoIncrease: 15 }
    },
    {
        id: '3E_CargoRack', name: '3E Cargo Rack', category: 'Optional', class: 3, rating: 'E',
        price: 4500, mass: 8, powerDraw: 0, compatibleSlotTypes: ['OptionalInternal'],
        minTechLevel: 1,
        description: 'Adds +16 tonnes of secured cargo space.',
        stats: { cargoIncrease: 16 }
    },
    {
        id: '4E_CargoRack', name: '4E Cargo Rack', category: 'Optional', class: 4, rating: 'E',
        price: 9000, mass: 16, powerDraw: 0, compatibleSlotTypes: ['OptionalInternal'],
        minTechLevel: 1,
        description: 'Adds +24 tonnes of secured cargo space.',
        stats: { cargoIncrease: 24 }
    },
    {
        id: '1B_FuelScoop', name: '1B Solar Fuel Scoop', category: 'Optional', class: 1, rating: 'B',
        price: 5250, mass: 2, powerDraw: 0.3, compatibleSlotTypes: ['OptionalInternal'],
        minTechLevel: 5,
        description: 'ReQax EM scoop: harvests hydrogen fuel near stars, auto-tractors nearby salvage, and enables cargo jettison.',
        stats: { fuelScoopRate: 0.45 }
    },
    {
        id: '1A_EscapeCapsule', name: '1A Escape Capsule', category: 'Optional', class: 1, rating: 'A',
        price: 10000, mass: 2, powerDraw: 0, compatibleSlotTypes: ['OptionalInternal', 'UtilityMount'],
        minTechLevel: 6,
        consumable: true,
        description: 'Xeeslan LSC 7 Escape Pod. Press [J] or auto-eject on hull failure to recover ship & credits (forfeits cargo, clears police record).',
        stats: { escapeCapsule: true }
    },
    {
        id: '1A_DockingComputer', name: '1A Docking Computer', category: 'Optional', class: 1, rating: 'A',
        price: 15000, mass: 2, powerDraw: 0.2, compatibleSlotTypes: ['OptionalInternal'],
        minTechLevel: 9,
        description: 'SinCorn RemLock automated docking system. Expands safe docking range and approach speed.',
        stats: { dockingAssist: true }
    },
    {
        id: '2A_GalacticHyperdrive', name: '2A Galactic Hyperdrive', category: 'Optional', class: 2, rating: 'A',
        price: 50000, mass: 6, powerDraw: 0.5, compatibleSlotTypes: ['OptionalInternal'],
        minTechLevel: 10,
        consumable: true,
        description: 'Xexor/Hikan single-use intergalactic drive. Unlocks one jump to another galaxy from the Galaxy Map.',
        stats: { galacticJump: true }
    },
];

export const getEquipmentById = (id: string): EquipmentItem | undefined =>
    EQUIPMENT_LIST.find(item => item.id === id);
