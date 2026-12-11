import { Ship, ShipForSale, ShipSlot, EquipmentItem, StarSystem } from '../types';
import { calculateShipStats, createShipFromSpec } from './shipService';
import { playerShipService } from './playerShipService';
import { SHIPS_FOR_SALE } from '../data/ships';
import { ledgerService } from './ledgerService';

class ShipyardService {
    public purchaseShip(
        shipToBuy: ShipForSale,
        system?: StarSystem
    ): { success: boolean; error?: string } {
        const currentShip = playerShipService.getShip();
        const tradeInValue = Math.round(currentShip.basePrice * 0.7);
        const cargoValue = currentShip.cargo.reduce((acc, item) => acc + (item.quantity * item.weight * 50), 0);
        const finalCost = shipToBuy.price - tradeInValue - cargoValue;

        if (currentShip.credits < finalCost) {
            return { success: false, error: 'Insufficient credits for this transaction.' };
        }

        const newShip = createShipFromSpec(shipToBuy.type, shipToBuy.type, currentShip.credits - finalCost);

        // Carry over non-ship-specific properties like position and legal status
        newShip.position = currentShip.position;
        newShip.velocity = { x: 0, y: 0, z: 0 };
        newShip.angle = 0;
        newShip.legalStatus = currentShip.legalStatus;

        playerShipService.setShip(newShip);

        ledgerService.record({
            systemId: system?.id,
            systemName: system?.name || 'Shipyard',
            type: 'SHIPYARD',
            category: 'SHIP_GEAR',
            creditDelta: -finalCost,
            commodity: `Commissioned ${shipToBuy.type}`,
            detail: `Trade-in ${currentShip.type} (-${tradeInValue.toLocaleString()} ©${
                cargoValue > 0 ? `, cargo -${cargoValue.toLocaleString()} ©` : ''
            })`,
            quantity: 1,
            pricePerUnit: shipToBuy.price,
            totalValue: Math.abs(finalCost),
        });

        return { success: true };
    }

    public equipModule(
        slot: ShipSlot,
        itemToEquip: EquipmentItem,
        systemTechLevel?: number,
        system?: StarSystem
    ): { success: boolean; error?: string } {
        const currentShip = playerShipService.getShip();

        if (
            systemTechLevel !== undefined &&
            itemToEquip.minTechLevel !== undefined &&
            systemTechLevel < itemToEquip.minTechLevel
        ) {
            return {
                success: false,
                error: `${itemToEquip.name} requires Tech Level ${itemToEquip.minTechLevel}+ (this station is TL ${systemTechLevel}).`,
            };
        }

        // Prevent equipping incompatible items (e.g., Extra Energy Unit vs Naval Energy Unit)
        if (itemToEquip.incompatibleWith && itemToEquip.incompatibleWith.length > 0) {
            const conflictSlot = currentShip.slots.find(
                s => s !== slot && s.equippedItem && itemToEquip.incompatibleWith!.includes(s.equippedItem.id)
            );
            if (conflictSlot?.equippedItem) {
                return {
                    success: false,
                    error: `Incompatible with installed ${conflictSlot.equippedItem.name}. Uninstall it first.`,
                };
            }
        }

        // Also enforce reverse incompatibility from already-installed modules
        const reverseConflict = currentShip.slots.find(
            s => s !== slot && s.equippedItem?.incompatibleWith?.includes(itemToEquip.id)
        );
        if (reverseConflict?.equippedItem) {
            return {
                success: false,
                error: `Incompatible with installed ${reverseConflict.equippedItem.name}. Uninstall it first.`,
            };
        }

        // Prevent duplicate singleton utility/special systems (e.g., two ECMs, two Docking Computers, two Fuel Scoops)
        const isSingleton =
            itemToEquip.stats.ecmCapable ||
            itemToEquip.stats.ecmJammer ||
            itemToEquip.stats.dockingAssist ||
            itemToEquip.stats.fuelScoopRate ||
            itemToEquip.stats.galacticJump ||
            itemToEquip.stats.escapeCapsule ||
            itemToEquip.stats.energyBomb ||
            itemToEquip.stats.retroRockets ||
            itemToEquip.stats.cloakingDevice ||
            itemToEquip.stats.energyRechargeMultiplier;

        if (isSingleton) {
            const alreadyElsewhere = currentShip.slots.some(
                s => s !== slot && s.equippedItem?.id === itemToEquip.id
            );
            if (alreadyElsewhere) {
                return {
                    success: false,
                    error: `${itemToEquip.name} is already installed in another bay.`,
                };
            }
        }

        const currentItem = slot.equippedItem;
        const priceDifference =
            itemToEquip.price - (currentItem?.price ? Math.round(currentItem.price * 0.9) : 0);

        if (currentShip.credits < priceDifference) {
            return { success: false, error: 'Insufficient credits.' };
        }

        // Per Alite lore, Retro Rockets yield a gamble of 3 to 5 bursts per fitted set
        const initialCharges = itemToEquip.stats.retroRockets
            ? 3 + Math.floor(Math.random() * 3)
            : itemToEquip.maxCharges;

        const newSlots = currentShip.slots.map(s => {
            if (s === slot) {
                return {
                    ...s,
                    equippedItem: itemToEquip,
                    chargesRemaining: initialCharges,
                };
            }
            return s;
        });

        const shipSpec = this.getShipSpec(currentShip.type);
        if (!shipSpec) {
            return { success: false, error: 'Could not find current ship specifications.' };
        }

        const newStats = calculateShipStats(shipSpec, newSlots);

        // Ensure replacing a cargo rack does not leave cargo overflowing the hold
        const currentCargoWeight = currentShip.cargo.reduce(
            (sum, c) => sum + c.quantity * c.weight,
            0
        );
        if (currentCargoWeight > newStats.cargoCapacity) {
            return {
                success: false,
                error: `Cargo hold currently holds ${currentCargoWeight}t, exceeding the new ${newStats.cargoCapacity}t capacity. Sell cargo first.`,
            };
        }

        const newShip: Ship = {
            ...currentShip,
            credits: currentShip.credits - priceDifference,
            slots: newSlots,
            maxShields: newStats.maxShields,
            cargoCapacity: newStats.cargoCapacity,
            maxEnergy: newStats.maxEnergy,
            maxFuel: newStats.maxFuel,
            missiles: newStats.missiles,
            maxMissiles: newStats.maxMissiles,
            fuel: Math.min(currentShip.fuel, newStats.maxFuel),
            shields:
                newStats.maxShields > currentShip.maxShields
                    ? newStats.maxShields
                    : Math.min(currentShip.shields, newStats.maxShields),
            energy:
                newStats.maxEnergy > currentShip.maxEnergy
                    ? newStats.maxEnergy
                    : Math.min(currentShip.energy, newStats.maxEnergy),
        };

        playerShipService.setShip(newShip);

        const isOrdnance = slot.type === 'MissilePylon' || itemToEquip.category === 'Ordnance';
        ledgerService.record({
            systemId: system?.id,
            systemName: system?.name || 'Outfitting',
            type: isOrdnance ? 'ORDNANCE' : 'OUTFITTING',
            category: isOrdnance ? 'SERVICES' : 'SHIP_GEAR',
            creditDelta: -priceDifference,
            commodity: itemToEquip.name,
            detail: currentItem
                ? `Replaced ${currentItem.name} (trade-in +${Math.round(currentItem.price * 0.9).toLocaleString()} ©)`
                : `Fitted ${itemToEquip.class}${itemToEquip.rating} module`,
            quantity: 1,
            pricePerUnit: itemToEquip.price,
            totalValue: Math.abs(priceDifference),
        });

        return { success: true };
    }

    public sellModule(
        slot: ShipSlot,
        system?: StarSystem
    ): { success: boolean; error?: string; refund?: number } {
        const currentShip = playerShipService.getShip();
        if (!slot.equippedItem) {
            return { success: false, error: 'Slot is already empty.' };
        }

        const itemToSell = slot.equippedItem;
        const sellPrice = Math.round(itemToSell.price * 0.9);

        const newSlots = currentShip.slots.map(s => {
            if (s === slot) {
                return { ...s, equippedItem: null, chargesRemaining: undefined };
            }
            return s;
        });

        const shipSpec = this.getShipSpec(currentShip.type);
        if (!shipSpec) {
            return { success: false, error: 'Could not find current ship specifications.' };
        }

        const newStats = calculateShipStats(shipSpec, newSlots);

        const currentCargoWeight = currentShip.cargo.reduce(
            (sum, c) => sum + c.quantity * c.weight,
            0
        );
        if (currentCargoWeight > newStats.cargoCapacity) {
            return {
                success: false,
                error: `Cannot uninstall ${itemToSell.name}: ${currentCargoWeight}t cargo exceeds remaining ${newStats.cargoCapacity}t capacity.`,
            };
        }

        const newShip: Ship = {
            ...currentShip,
            credits: currentShip.credits + sellPrice,
            slots: newSlots,
            maxShields: newStats.maxShields,
            cargoCapacity: newStats.cargoCapacity,
            maxEnergy: newStats.maxEnergy,
            maxFuel: newStats.maxFuel,
            missiles: newStats.missiles,
            maxMissiles: newStats.maxMissiles,
            fuel: Math.min(currentShip.fuel, newStats.maxFuel),
            shields: Math.min(currentShip.shields, newStats.maxShields),
            energy: Math.min(currentShip.energy, newStats.maxEnergy),
        };

        playerShipService.setShip(newShip);

        const isOrdnance = slot.type === 'MissilePylon' || itemToSell.category === 'Ordnance';
        ledgerService.record({
            systemId: system?.id,
            systemName: system?.name || 'Outfitting',
            type: isOrdnance ? 'ORDNANCE' : 'OUTFITTING',
            category: isOrdnance ? 'SERVICES' : 'SHIP_GEAR',
            creditDelta: sellPrice,
            commodity: itemToSell.name,
            detail: 'Uninstalled & sold (90% salvage)',
            quantity: 1,
            pricePerUnit: sellPrice,
            totalValue: sellPrice,
        });

        return { success: true, refund: sellPrice };
    }

    /**
     * Consumes a single-use equipped item (e.g. Energy Bomb, Escape Capsule, Galactic Hyperdrive).
     */
    public consumeEquipment(
        predicate: (item: EquipmentItem) => boolean
    ): { consumed: boolean; itemName?: string } {
        const currentShip = playerShipService.getShip();
        const targetIndex = currentShip.slots.findIndex(
            s => s.equippedItem !== null && predicate(s.equippedItem)
        );
        if (targetIndex === -1) return { consumed: false };

        const consumedName = currentShip.slots[targetIndex].equippedItem?.name;
        const newSlots = currentShip.slots.map((s, idx) =>
            idx === targetIndex ? { ...s, equippedItem: null, chargesRemaining: undefined } : s
        );

        const shipSpec = this.getShipSpec(currentShip.type);
        const newStats = shipSpec ? calculateShipStats(shipSpec, newSlots) : null;

        playerShipService.setShip({
            ...currentShip,
            slots: newSlots,
            ...(newStats
                ? {
                      maxShields: newStats.maxShields,
                      cargoCapacity: newStats.cargoCapacity,
                      maxEnergy: newStats.maxEnergy,
                      maxFuel: newStats.maxFuel,
                      missiles: newStats.missiles,
                      maxMissiles: newStats.maxMissiles,
                  }
                : {}),
        });

        return { consumed: true, itemName: consumedName };
    }

    /**
     * Fires one Retro Rocket burst and removes the module once its charges are exhausted.
     */
    public useRetroRocketCharge(): { fired: boolean; remaining: number } {
        const currentShip = playerShipService.getShip();
        const targetIndex = currentShip.slots.findIndex(
            s => s.equippedItem?.stats.retroRockets
        );
        if (targetIndex === -1) return { fired: false, remaining: 0 };

        const slot = currentShip.slots[targetIndex];
        const currentCharges = slot.chargesRemaining ?? slot.equippedItem?.maxCharges ?? 4;
        const remaining = Math.max(0, currentCharges - 1);

        const newSlots = currentShip.slots.map((s, idx) => {
            if (idx !== targetIndex) return s;
            if (remaining <= 0) {
                return { ...s, equippedItem: null, chargesRemaining: undefined };
            }
            return { ...s, chargesRemaining: remaining };
        });

        playerShipService.setShip({
            ...currentShip,
            slots: newSlots,
        });

        return { fired: true, remaining };
    }

    private getShipSpec(type: string) {
        const saleInfo = SHIPS_FOR_SALE.find((s: ShipForSale) => s.type === type);
        return saleInfo?.spec;
    }
}

export const shipyardService = new ShipyardService();