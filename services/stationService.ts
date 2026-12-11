/**
 * Station Services - Refueling, Hull Repair, Missile Rearming/Selling, Fines, and Equipment Queries
 * Ported from FuelConsumptionSystem, DockingSystem & Alite equipment.plist mechanics
 */

import { Ship, StarSystem } from '../types';
import { playerShipService } from './playerShipService';
import { commanderService } from './commanderService';
import { planetStationGenerator } from '../src/game/procedural/PlanetStationGenerator';
import { HOMING_MISSILE_ID, getEquipmentById } from '../data/equipment';
import { ledgerService } from './ledgerService';

export interface StationServiceQuote {
  fuelNeeded: number;
  fuelCost: number;
  fuelUnitPrice: number;
  hullNeeded: number;
  repairCost: number;
  repairUnitPrice: number;
  missilesNeeded: number;
  rearmCost: number;
  missileUnitPrice: number;
  missileSellPrice: number;
  bountyOwed: number;
  canPayFinesHere: boolean;
}

export interface ServiceResult {
  success: boolean;
  message: string;
}

export interface ShipEquipmentCapabilities {
  fuelScoopRate: number;
  dockingAssist: boolean;
  galacticJump: boolean;
  ecmCapable: boolean;
  ecmJammer: boolean;
  jumpBoost: number;
  energyRechargeMultiplier: number;
  escapeCapsule: boolean;
  energyBomb: boolean;
  retroRocketsCharges: number;
  cloakingDevice: boolean;
  hasMiningLaser: boolean;
}

export function getShipEquipmentCapabilities(ship: Ship): ShipEquipmentCapabilities {
  let fuelScoopRate = 0;
  let dockingAssist = false;
  let galacticJump = false;
  let ecmCapable = false;
  let ecmJammer = false;
  let jumpBoost = 0;
  let energyRechargeMultiplier = 1.0;
  let escapeCapsule = false;
  let energyBomb = false;
  let retroRocketsCharges = 0;
  let cloakingDevice = false;
  let hasMiningLaser = false;

  for (const slot of ship.slots) {
    const item = slot.equippedItem;
    const stats = item?.stats;
    if (!item || !stats) continue;
    if (stats.fuelScoopRate) fuelScoopRate = Math.max(fuelScoopRate, stats.fuelScoopRate);
    if (stats.dockingAssist) dockingAssist = true;
    if (stats.galacticJump) galacticJump = true;
    if (stats.ecmCapable) ecmCapable = true;
    if (stats.ecmJammer) ecmJammer = true;
    if (stats.jumpBoost) jumpBoost += stats.jumpBoost;
    if (stats.energyRechargeMultiplier) {
      energyRechargeMultiplier = Math.max(energyRechargeMultiplier, stats.energyRechargeMultiplier);
    }
    if (stats.escapeCapsule) escapeCapsule = true;
    if (stats.energyBomb) energyBomb = true;
    if (stats.retroRockets) {
      retroRocketsCharges += slot.chargesRemaining ?? item.maxCharges ?? 4;
    }
    if (stats.cloakingDevice) cloakingDevice = true;
    if (stats.isMiningLaser) hasMiningLaser = true;
  }

  return {
    fuelScoopRate,
    dockingAssist,
    galacticJump,
    ecmCapable,
    ecmJammer,
    jumpBoost,
    energyRechargeMultiplier,
    escapeCapsule,
    energyBomb,
    retroRocketsCharges,
    cloakingDevice,
    hasMiningLaser,
  };
}

class StationService {
  public getQuotes(ship: Ship, system: StarSystem): StationServiceQuote {
    const profile = planetStationGenerator.getSystemProfile(system);
    const station = profile.primaryStation;
    const commander = commanderService.getCommander();

    // Small reputation discount (up to 15%) if well-liked by GalCop or Traders
    const avgRep =
      ((commander.factionReputation['GalCop Federal Authority'] ?? 0) +
        (commander.factionReputation['Free Traders Guild'] ?? 0)) /
      2;
    const discountMult = avgRep > 50 ? 0.85 : avgRep > 20 ? 0.9 : 1.0;

    const fuelUnitPrice = Math.max(3, Math.round(station.fuelPricePerLY * discountMult));
    const repairUnitPrice = Math.max(4, Math.round(station.repairCostPerHull * discountMult));
    const missileUnitPrice = Math.max(100, Math.round(station.missileCost * discountMult));
    const missileSellPrice = Math.round((getEquipmentById(HOMING_MISSILE_ID)?.price ?? 300) * 0.9);

    const fuelNeeded = Math.max(0, Number((ship.maxFuel - ship.fuel).toFixed(2)));
    const fuelCost = fuelNeeded > 0.01 ? Math.max(1, Math.ceil(fuelNeeded * fuelUnitPrice)) : 0;

    const hullNeeded = Math.max(0, Math.ceil(ship.maxHull - ship.hull));
    const repairCost = hullNeeded * repairUnitPrice;

    const maxMissiles = ship.maxMissiles || 0;
    const missilesNeeded = Math.max(0, maxMissiles - (ship.missiles || 0));
    const rearmCost = missilesNeeded * missileUnitPrice;

    return {
      fuelNeeded,
      fuelCost,
      fuelUnitPrice,
      hullNeeded,
      repairCost,
      repairUnitPrice,
      missilesNeeded,
      rearmCost,
      missileUnitPrice,
      missileSellPrice,
      bountyOwed: commander.bountyOwed,
      canPayFinesHere: station.services.legalOffice,
    };
  }

  public refuelFull(system: StarSystem): ServiceResult {
    const ship = playerShipService.getShip();
    const quote = this.getQuotes(ship, system);

    if (quote.fuelNeeded <= 0.01) {
      return { success: false, message: 'Hydrogen fuel tanks are already at 100%.' };
    }

    if (ship.credits >= quote.fuelCost) {
      playerShipService.setShip({
        ...ship,
        fuel: ship.maxFuel,
        credits: ship.credits - quote.fuelCost,
      });
      ledgerService.record({
        systemId: system.id,
        systemName: system.name,
        type: 'REFUEL',
        category: 'SERVICES',
        creditDelta: -quote.fuelCost,
        commodity: 'Hydrogen Fuel',
        detail: `+${quote.fuelNeeded.toFixed(1)} LY @ ${quote.fuelUnitPrice} ©/LY`,
        quantity: quote.fuelNeeded,
        pricePerUnit: quote.fuelUnitPrice,
        totalValue: quote.fuelCost,
      });
      return {
        success: true,
        message: `Refueled +${quote.fuelNeeded.toFixed(1)} LY for ${quote.fuelCost.toLocaleString()} ©.`,
      };
    }

    // Partial refuel with remaining credits
    const affordableLY = Number((ship.credits / quote.fuelUnitPrice).toFixed(2));
    if (affordableLY < 0.2) {
      return {
        success: false,
        message: `Insufficient credits for fuel (${quote.fuelCost.toLocaleString()} © required).`,
      };
    }

    const partialCost = Math.min(ship.credits, Math.ceil(affordableLY * quote.fuelUnitPrice));
    playerShipService.setShip({
      ...ship,
      fuel: Math.min(ship.maxFuel, Number((ship.fuel + affordableLY).toFixed(2))),
      credits: ship.credits - partialCost,
    });
    ledgerService.record({
      systemId: system.id,
      systemName: system.name,
      type: 'REFUEL',
      category: 'SERVICES',
      creditDelta: -partialCost,
      commodity: 'Hydrogen Fuel (Partial)',
      detail: `+${affordableLY.toFixed(1)} LY @ ${quote.fuelUnitPrice} ©/LY`,
      quantity: affordableLY,
      pricePerUnit: quote.fuelUnitPrice,
      totalValue: partialCost,
    });
    return {
      success: true,
      message: `Partial refuel: +${affordableLY.toFixed(1)} LY for ${partialCost.toLocaleString()} ©.`,
    };
  }

  public repairHullFull(system: StarSystem): ServiceResult {
    const ship = playerShipService.getShip();
    const quote = this.getQuotes(ship, system);

    if (quote.hullNeeded <= 0) {
      return { success: false, message: 'Hull integrity is already at 100%.' };
    }

    if (ship.credits >= quote.repairCost) {
      playerShipService.setShip({
        ...ship,
        hull: ship.maxHull,
        credits: ship.credits - quote.repairCost,
      });
      ledgerService.record({
        systemId: system.id,
        systemName: system.name,
        type: 'REPAIR',
        category: 'SERVICES',
        creditDelta: -quote.repairCost,
        commodity: 'Hull Repair',
        detail: `+${quote.hullNeeded} integrity @ ${quote.repairUnitPrice} ©/pt`,
        quantity: quote.hullNeeded,
        pricePerUnit: quote.repairUnitPrice,
        totalValue: quote.repairCost,
      });
      return {
        success: true,
        message: `Hull repaired (+${quote.hullNeeded} integrity) for ${quote.repairCost.toLocaleString()} ©.`,
      };
    }

    const affordableHull = Math.floor(ship.credits / quote.repairUnitPrice);
    if (affordableHull <= 0) {
      return {
        success: false,
        message: `Insufficient credits for hull repairs (${quote.repairCost.toLocaleString()} © required).`,
      };
    }

    const cost = affordableHull * quote.repairUnitPrice;
    playerShipService.setShip({
      ...ship,
      hull: Math.min(ship.maxHull, ship.hull + affordableHull),
      credits: ship.credits - cost,
    });
    ledgerService.record({
      systemId: system.id,
      systemName: system.name,
      type: 'REPAIR',
      category: 'SERVICES',
      creditDelta: -cost,
      commodity: 'Hull Repair (Partial)',
      detail: `+${affordableHull} integrity @ ${quote.repairUnitPrice} ©/pt`,
      quantity: affordableHull,
      pricePerUnit: quote.repairUnitPrice,
      totalValue: cost,
    });
    return {
      success: true,
      message: `Partial hull patch: +${affordableHull} integrity for ${cost.toLocaleString()} ©.`,
    };
  }

  public rearmMissiles(system: StarSystem, quantity?: number): ServiceResult {
    const ship = playerShipService.getShip();
    const quote = this.getQuotes(ship, system);

    if (quote.missilesNeeded <= 0) {
      return { success: false, message: 'Missile bays are already fully armed.' };
    }

    const count = Math.min(quote.missilesNeeded, quantity ?? quote.missilesNeeded);
    const cost = count * quote.missileUnitPrice;

    if (ship.credits < cost) {
      return {
        success: false,
        message: `Insufficient credits to purchase ${count} missile(s) (${cost.toLocaleString()} ©).`,
      };
    }

    const missileItem = getEquipmentById(HOMING_MISSILE_ID) || null;
    let remainingToLoad = count;
    const updatedSlots = ship.slots.map(slot => {
      if (slot.type === 'MissilePylon' && !slot.equippedItem && remainingToLoad > 0 && missileItem) {
        remainingToLoad -= 1;
        return { ...slot, equippedItem: missileItem };
      }
      return slot;
    });

    playerShipService.setShip({
      ...ship,
      slots: updatedSlots,
      missiles: (ship.missiles || 0) + count,
      credits: ship.credits - cost,
    });
    ledgerService.record({
      systemId: system.id,
      systemName: system.name,
      type: 'ORDNANCE',
      category: 'SERVICES',
      creditDelta: -cost,
      commodity: 'Homing Missile',
      detail: `Rearmed ${count}x @ ${quote.missileUnitPrice.toLocaleString()} ©`,
      quantity: count,
      pricePerUnit: quote.missileUnitPrice,
      totalValue: cost,
    });
    return {
      success: true,
      message: `Loaded ${count} Homing Missile${count > 1 ? 's' : ''} for ${cost.toLocaleString()} ©.`,
    };
  }

  public sellMissiles(system: StarSystem, quantity: number = 1): ServiceResult {
    const ship = playerShipService.getShip();
    const loadedCount = ship.missiles || 0;
    if (loadedCount <= 0) {
      return { success: false, message: 'No missiles loaded to sell.' };
    }

    const quote = this.getQuotes(ship, system);
    const count = Math.min(loadedCount, Math.max(1, quantity));
    const refund = count * quote.missileSellPrice;

    let remainingToUnload = count;
    const updatedSlots = ship.slots.map(slot => {
      if (slot.type === 'MissilePylon' && slot.equippedItem && remainingToUnload > 0) {
        remainingToUnload -= 1;
        return { ...slot, equippedItem: null, chargesRemaining: undefined };
      }
      return slot;
    });

    playerShipService.setShip({
      ...ship,
      slots: updatedSlots,
      missiles: Math.max(0, loadedCount - count),
      credits: ship.credits + refund,
    });
    ledgerService.record({
      systemId: system.id,
      systemName: system.name,
      type: 'ORDNANCE',
      category: 'SERVICES',
      creditDelta: refund,
      commodity: 'Homing Missile',
      detail: `Sold ${count}x @ ${quote.missileSellPrice.toLocaleString()} ©`,
      quantity: count,
      pricePerUnit: quote.missileSellPrice,
      totalValue: refund,
    });
    return {
      success: true,
      message: `Sold ${count} Homing Missile${count > 1 ? 's' : ''} for ${refund.toLocaleString()} ©.`,
    };
  }

  public payLegalFines(system: StarSystem): ServiceResult {
    const profile = planetStationGenerator.getSystemProfile(system);
    if (!profile.primaryStation.services.legalOffice) {
      return { success: false, message: 'No GalCop Legal Office operates in Anarchy space.' };
    }
    const result = commanderService.payFines();
    if (result.success) {
      ledgerService.record({
        systemId: system.id,
        systemName: system.name,
        type: 'FINE',
        category: 'SERVICES',
        creditDelta: -result.paid,
        commodity: 'GalCop Legal Fines',
        detail: 'Cleared criminal record to Clean',
        quantity: 1,
        pricePerUnit: result.paid,
        totalValue: result.paid,
      });
      return {
        success: true,
        message: `Paid ${result.paid.toLocaleString()} © in GalCop fines. Legal record restored to Clean.`,
      };
    }
    return { success: false, message: result.error || 'Could not process fine payment.' };
  }
}

export const stationService = new StationService();
