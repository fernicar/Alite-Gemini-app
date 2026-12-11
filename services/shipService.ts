import { Ship, ShipSlot, ShipSpec } from '../types';
import { SHIPS_FOR_SALE } from '../data/ships';
import { EQUIPMENT_LIST, HOMING_MISSILE_ID, getEquipmentById } from '../data/equipment';
import { getCommodityByName } from '../data/commodities';

// A pure function to calculate ship stats based on its spec and slots.
export const calculateShipStats = (spec: ShipSpec, slots: ShipSlot[]): {
    maxHull: number;
    maxShields: number;
    maxEnergy: number;
    cargoCapacity: number;
    maxFuel: number;
    missiles: number;
    maxMissiles: number;
} => {
    const bestPowerGenerated = slots.reduce(
        (best, s) => Math.max(best, s.equippedItem?.stats?.powerGenerated || 0),
        0
    );
    const bestShieldStrength = slots.reduce(
        (best, s) => Math.max(best, s.equippedItem?.stats?.shieldStrength || 0),
        0
    );
    
    const cargoIncrease = slots
        .map(s => s.equippedItem?.stats?.cargoIncrease || 0)
        .reduce((sum, increase) => sum + increase, 0);

    const jumpBoost = slots
        .map(s => s.equippedItem?.stats?.jumpBoost || 0)
        .reduce((sum, boost) => sum + boost, 0);

    const pylonSlots = slots.filter(s => s.type === 'MissilePylon');
    const maxMissiles = pylonSlots.length > 0 ? pylonSlots.length : (spec.maxMissiles || 0);
    const missiles = pylonSlots.filter(s => s.equippedItem !== null).length;

    const maxEnergy = bestPowerGenerated > 0 ? bestPowerGenerated : spec.maxEnergy;
    const maxShields = bestShieldStrength > 0 ? bestShieldStrength : spec.shields;
    const cargoCapacity = spec.cargoCapacity + cargoIncrease;
    const maxHull = spec.hull;
    const maxFuel = Number((spec.maxFuel + jumpBoost).toFixed(1));

    return { maxHull, maxShields, maxEnergy, cargoCapacity, maxFuel, missiles, maxMissiles };
};

/**
 * Ensures any ship (including legacy localStorage saves) has MissilePylon slots
 * synchronized with its missile count and refreshes equipped item metadata from EQUIPMENT_LIST.
 */
export const normalizeShipEquipment = (ship: Ship): Ship => {
    const spec = SHIPS_FOR_SALE.find(s => s.type === ship.type)?.spec;
    const missileItem = getEquipmentById(HOMING_MISSILE_ID) || null;

    // Refresh equipped item definitions so newly added stats/flags apply to saved ships
    let slots: ShipSlot[] = (ship.slots || []).map(slot => {
        if (!slot.equippedItem) return { ...slot, equippedItem: null };
        const fresh = getEquipmentById(slot.equippedItem.id) || slot.equippedItem;
        return {
            ...slot,
            equippedItem: fresh,
            chargesRemaining:
                slot.chargesRemaining !== undefined
                    ? slot.chargesRemaining
                    : fresh.maxCharges,
        };
    });

    const existingPylons = slots.filter(s => s.type === 'MissilePylon');
    const targetMaxMissiles = spec?.maxMissiles ?? ship.maxMissiles ?? 0;

    if (existingPylons.length === 0 && targetMaxMissiles > 0) {
        const loadedCount = Math.max(0, Math.min(targetMaxMissiles, ship.missiles ?? targetMaxMissiles));
        const newPylons: ShipSlot[] = Array.from({ length: targetMaxMissiles }, (_, idx) => ({
            type: 'MissilePylon',
            size: 1,
            equippedItem: idx < loadedCount ? missileItem : null,
        }));

        // Insert MissilePylons directly after Hardpoints for clean Outfitting grouping
        let insertIndex = 0;
        for (let i = 0; i < slots.length; i++) {
            if (slots[i].type === 'Hardpoint') insertIndex = i + 1;
        }
        slots = [
            ...slots.slice(0, insertIndex),
            ...newPylons,
            ...slots.slice(insertIndex),
        ];
    }

    const pylonSlots = slots.filter(s => s.type === 'MissilePylon');
    const missiles = pylonSlots.length > 0
        ? pylonSlots.filter(s => s.equippedItem !== null).length
        : (ship.missiles || 0);
    const maxMissiles = pylonSlots.length > 0
        ? pylonSlots.length
        : targetMaxMissiles;

    const normalizedCargo = (ship.cargo || []).map(item => {
        const canonical = getCommodityByName(item.name);
        return canonical ? { ...item, weight: canonical.weight } : item;
    });

    if (spec) {
        const synced = calculateShipStats(spec, slots);
        return {
            ...ship,
            slots,
            cargo: normalizedCargo,
            missiles,
            maxMissiles,
            maxHull: synced.maxHull,
            maxShields: synced.maxShields,
            maxEnergy: synced.maxEnergy,
            cargoCapacity: synced.cargoCapacity,
            maxFuel: synced.maxFuel,
            hull: Math.max(0, Math.min(synced.maxHull, ship.hull)),
            shields: Math.max(0, Math.min(synced.maxShields, ship.shields)),
            energy: Math.max(0, Math.min(synced.maxEnergy, ship.energy)),
            fuel: Math.max(0, Math.min(synced.maxFuel, ship.fuel)),
        };
    }

    return {
        ...ship,
        slots,
        cargo: normalizedCargo,
        missiles,
        maxMissiles,
    };
};

// Function to create a ship from a spec, with default equipment.
export const createShipFromSpec = (type: string, name: string, credits: number): Ship => {
    const shipSpecData = SHIPS_FOR_SALE.find(s => s.type === type);
    if (!shipSpecData) {
        throw new Error(`Could not find ship spec for '${type}'`);
    }
    const spec = shipSpecData.spec;

    // Create empty slots
    const equippedSlots: ShipSlot[] = spec.slots.map(s => ({ ...s, equippedItem: null }));

    // Equip default E-rated core internals
    for (const slot of equippedSlots) {
        // Equip a Power Plant if one isn't equipped yet
        const hasPP = equippedSlots.some(s => s.equippedItem?.id.endsWith('PowerPlant'));
        if (!hasPP && slot.type === 'CoreInternal' && !slot.equippedItem) {
            const defaultPP = EQUIPMENT_LIST.find(e => e.id.endsWith('PowerPlant') && e.class <= slot.size && e.rating === 'E');
            if (defaultPP) {
                 slot.equippedItem = defaultPP;
                 continue;
            }
        }
        
        // Equip a Shield Generator if one isn't equipped yet
        const hasShield = equippedSlots.some(s => s.equippedItem?.id.endsWith('ShieldGen'));
        if (!hasShield && (slot.type === 'OptionalInternal' || slot.type === 'CoreInternal') && !slot.equippedItem) {
            const defaultSG = EQUIPMENT_LIST.find(e => e.id.endsWith('ShieldGen') && e.class <= slot.size && e.rating === 'E');
            if (defaultSG) {
                slot.equippedItem = defaultSG;
                continue;
            }
        }
    }
    
    // Equip default lasers on empty hardpoints
    for (const slot of equippedSlots) {
        if (slot.type === 'Hardpoint' && !slot.equippedItem) {
            const defaultLaser = EQUIPMENT_LIST.find(e => e.id.endsWith('PulseLaser') && e.class <= slot.size && e.rating === 'E');
            if (defaultLaser) {
                slot.equippedItem = defaultLaser;
            }
        }
    }

    // Equip default Homing Missiles on missile pylons
    const defaultMissile = getEquipmentById(HOMING_MISSILE_ID);
    if (defaultMissile) {
        for (const slot of equippedSlots) {
            if (slot.type === 'MissilePylon' && !slot.equippedItem) {
                slot.equippedItem = defaultMissile;
            }
        }
    }

    // Recalculate stats based on equipped modules
    const { maxHull, maxShields, maxEnergy, cargoCapacity, maxFuel, missiles, maxMissiles } = calculateShipStats(spec, equippedSlots);
    
    return {
        id: `player-${Date.now()}`,
        name: name,
        type: type,
        hull: maxHull,
        maxHull: maxHull,
        shields: maxShields,
        maxShields: maxShields,
        fuel: maxFuel,
        maxFuel: maxFuel,
        energy: maxEnergy,
        maxEnergy: maxEnergy,
        cargoCapacity: cargoCapacity,
        cargo: [],
        credits: credits,
        basePrice: spec.basePrice,
        slots: equippedSlots,
        position: { x: 0, y: 0, z: 0 },
        velocity: { x: 0, y: 0, z: 0 },
        angle: 0,
        energyPips: { sys: 2, eng: 2, wep: 2 },
        missiles,
        maxMissiles,
        legalStatus: 'Clean',
    };
};

// The initial ship creation logic, moved from App.tsx.
export const createInitialShip = (): Ship => {
    const initialShip = createShipFromSpec('Cobra Mk III', 'Stardust Drifter', 5000);
    // Add starting cargo for the player
    initialShip.cargo = [
        { name: 'Food Rations', quantity: 5, weight: getCommodityByName('Food Rations')?.weight ?? 1 },
        { name: 'Machine Parts', quantity: 2, weight: getCommodityByName('Machine Parts')?.weight ?? 3 },
    ];
    return initialShip;
};
