import { EquipmentItem } from '../types';

export const EQUIPMENT_LIST: EquipmentItem[] = [
    // Weapons
    {
        id: '1E_PulseLaser', name: '1E Pulse Laser', category: 'Weapon', class: 1, rating: 'E',
        price: 2500, mass: 2, powerDraw: 0.6, compatibleSlotTypes: ['Hardpoint'],
        description: 'Standard GalCop pulse laser. Low heat and reliable cadence.',
        stats: { damage: 10, rate: 3 }
    },
    {
        id: '1E_BeamLaser', name: '1E Beam Laser', category: 'Weapon', class: 1, rating: 'E',
        price: 7500, mass: 3, powerDraw: 1.2, compatibleSlotTypes: ['Hardpoint'],
        description: 'Focused continuous beam emitter with improved shield penetration.',
        stats: { damage: 15, rate: 4 }
    },
    {
        id: '2C_MilitaryLaser', name: '2C Military Laser', category: 'Weapon', class: 2, rating: 'C',
        price: 18500, mass: 5, powerDraw: 2.0, compatibleSlotTypes: ['Hardpoint'],
        description: 'Heavy military-grade laser cannon favored by Elite bounty hunters.',
        stats: { damage: 28, rate: 5 }
    },
    // Core
    {
        id: '2E_PowerPlant', name: '2E Power Plant', category: 'Core', class: 2, rating: 'E',
        price: 2600, mass: 2.5, powerDraw: -9.6, compatibleSlotTypes: ['CoreInternal'],
        description: 'Compact fusion reactor for light starships.',
        stats: { powerGenerated: 9.6 }
    },
    {
        id: '3E_Thrusters', name: '3E Thrusters', category: 'Core', class: 3, rating: 'E',
        price: 8000, mass: 8, powerDraw: 3.0, compatibleSlotTypes: ['CoreInternal'],
        description: 'Standard maneuvering ion drives.',
        stats: {}
    },
    {
        id: '3E_FSD', name: '3E Frame Shift Drive', category: 'Core', class: 3, rating: 'E',
        price: 12000, mass: 5, powerDraw: 0.5, compatibleSlotTypes: ['CoreInternal'],
        description: 'Standard hyperspace drive core.',
        stats: { jumpBoost: 0 }
    },
    {
        id: '3B_FSD', name: '3B Long-Range FSD', category: 'Core', class: 3, rating: 'B',
        price: 24000, mass: 6, powerDraw: 0.8, compatibleSlotTypes: ['CoreInternal'],
        description: 'Enhanced hyperspace coil extending maximum fuel tank capacity by +3 LY.',
        stats: { jumpBoost: 3 }
    },
    {
        id: '4E_PowerPlant', name: '4E Power Plant', category: 'Core', class: 4, rating: 'E',
        price: 26200, mass: 10, powerDraw: -12.8, compatibleSlotTypes: ['CoreInternal'],
        description: 'High-output reactor for multi-role hulls.',
        stats: { powerGenerated: 15 }
    },
    {
        id: '4B_PowerPlant', name: '4B Military Reactor', category: 'Core', class: 4, rating: 'B',
        price: 42000, mass: 11, powerDraw: -22.0, compatibleSlotTypes: ['CoreInternal'],
        description: 'Overclocked naval core supplying rapid weapon recharge reserves.',
        stats: { powerGenerated: 24 }
    },
    {
        id: '3E_ShieldGen', name: '3E Shield Generator', category: 'Core', class: 3, rating: 'E',
        price: 9000, mass: 8, powerDraw: 2.0, compatibleSlotTypes: ['CoreInternal', 'OptionalInternal'],
        description: 'Baseline deflector bubble protecting hull plating.',
        stats: { shieldStrength: 100 }
    },
    {
        id: '4E_ShieldGen', name: '4E Shield Generator', category: 'Core', class: 4, rating: 'E',
        price: 28000, mass: 10, powerDraw: 2.5, compatibleSlotTypes: ['CoreInternal', 'OptionalInternal'],
        description: 'Reinforced deflector array for heavy engagements.',
        stats: { shieldStrength: 140 }
    },
    {
        id: '4A_NavalShield', name: '4A Naval Energy Unit', category: 'Core', class: 4, rating: 'A',
        price: 55000, mass: 12, powerDraw: 3.2, compatibleSlotTypes: ['CoreInternal', 'OptionalInternal'],
        description: 'Top-tier military shield matrix rated for Constrictor-class encounters.',
        stats: { shieldStrength: 210 }
    },
    // Utility Mounts
    {
        id: '1A_ECM', name: '1A E.C.M. System', category: 'Utility', class: 1, rating: 'A',
        price: 6000, mass: 1, powerDraw: 0.4, compatibleSlotTypes: ['UtilityMount'],
        description: 'Electronic Counter-Measures that jam incoming hostile missiles.',
        stats: { ecmCapable: true }
    },
    // Optional Internals
    {
        id: '1E_CargoRack', name: '1E Cargo Rack', category: 'Optional', class: 1, rating: 'E',
        price: 1000, mass: 2, powerDraw: 0, compatibleSlotTypes: ['OptionalInternal'],
        description: 'Adds +4 tonnes of secured cargo space.',
        stats: { cargoIncrease: 4 }
    },
    {
        id: '2E_CargoRack', name: '2E Cargo Rack', category: 'Optional', class: 2, rating: 'E',
        price: 2200, mass: 4, powerDraw: 0, compatibleSlotTypes: ['OptionalInternal'],
        description: 'Adds +8 tonnes of secured cargo space.',
        stats: { cargoIncrease: 8 }
    },
    {
        id: '3E_CargoRack', name: '3E Cargo Rack', category: 'Optional', class: 3, rating: 'E',
        price: 4500, mass: 8, powerDraw: 0, compatibleSlotTypes: ['OptionalInternal'],
        description: 'Adds +16 tonnes of secured cargo space.',
        stats: { cargoIncrease: 16 }
    },
    {
        id: '4E_CargoRack', name: '4E Cargo Rack', category: 'Optional', class: 4, rating: 'E',
        price: 9000, mass: 16, powerDraw: 0, compatibleSlotTypes: ['OptionalInternal'],
        description: 'Adds +24 tonnes of secured cargo space.',
        stats: { cargoIncrease: 24 }
    },
    {
        id: '1B_FuelScoop', name: '1B Solar Fuel Scoop', category: 'Optional', class: 1, rating: 'B',
        price: 5250, mass: 2, powerDraw: 0.3, compatibleSlotTypes: ['OptionalInternal'],
        description: 'Harvests hydrogen plasma when flying near a system star.',
        stats: { fuelScoopRate: 0.45 }
    },
    {
        id: '1A_DockingComputer', name: '1A Docking Computer', category: 'Optional', class: 1, rating: 'A',
        price: 15000, mass: 2, powerDraw: 0.2, compatibleSlotTypes: ['OptionalInternal'],
        description: 'Automated Coriolis approach computer. Triples safe docking range and speed.',
        stats: { dockingAssist: true }
    },
    {
        id: '2A_GalacticHyperdrive', name: '2A Galactic Hyperdrive', category: 'Optional', class: 2, rating: 'A',
        price: 50000, mass: 6, powerDraw: 0.5, compatibleSlotTypes: ['OptionalInternal'],
        description: 'Enables inter-galactic jumps across all 8 Galaxies from the Galaxy Map.',
        stats: { galacticJump: true }
    },
];
