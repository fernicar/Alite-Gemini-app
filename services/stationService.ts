/**
 * Station Services - Refueling, Hull Repair, Missile Rearming, Fines, and Equipment Queries
 * Ported from FuelConsumptionSystem & DockingSystem mechanics
 */

import { Ship, StarSystem } from '../types';
import { playerShipService } from './playerShipService';
import { commanderService } from './commanderService';
import { planetStationGenerator } from '../src/game/procedural/PlanetStationGenerator';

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
  bountyOwed: number;
  canPayFinesHere: boolean;
}

export interface ServiceResult {
  success: boolean;
  message: string;
}

export function getShipEquipmentCapabilities(ship: Ship): {
  fuelScoopRate: number;
  dockingAssist: boolean;
  galacticJump: boolean;
  ecmCapable: boolean;
  jumpBoost: number;
} {
  let fuelScoopRate = 0;
  let dockingAssist = false;
  let galacticJump = false;
  let ecmCapable = false;
  let jumpBoost = 0;

  for (const slot of ship.slots) {
    const stats = slot.equippedItem?.stats;
    if (!stats) continue;
    if (stats.fuelScoopRate) fuelScoopRate = Math.max(fuelScoopRate, stats.fuelScoopRate);
    if (stats.dockingAssist) dockingAssist = true;
    if (stats.galacticJump) galacticJump = true;
    if (stats.ecmCapable) ecmCapable = true;
    if (stats.jumpBoost) jumpBoost += stats.jumpBoost;
  }

  return { fuelScoopRate, dockingAssist, galacticJump, ecmCapable, jumpBoost };
}

class StationService {
  public getQuotes(ship: Ship, system: StarSystem): StationServiceQuote {
    const profile = planetStationGenerator.getSystemProfile(system);
    const station = profile.primaryStation;
    const commander = commanderService.getCommander();

    // Small reputation discount (up to 15%) if well-liked by GalCop or Traders
    const avgRep = ((commander.factionReputation['GalCop Federal Authority'] ?? 0) + (commander.factionReputation['Free Traders Guild'] ?? 0)) / 2;
    const discountMult = avgRep > 20 ? 0.9 : avgRep > 50 ? 0.85 : 1.0;

    const fuelUnitPrice = Math.max(3, Math.round(station.fuelPricePerLY * discountMult));
    const repairUnitPrice = Math.max(4, Math.round(station.repairCostPerHull * discountMult));
    const missileUnitPrice = Math.max(100, Math.round(station.missileCost * discountMult));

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
      return {
        success: true,
        message: `Refueled +${quote.fuelNeeded.toFixed(1)} LY for ${quote.fuelCost.toLocaleString()} ©.`,
      };
    }

    // Partial refuel with remaining credits
    const affordableLY = Number((ship.credits / quote.fuelUnitPrice).toFixed(2));
    if (affordableLY < 0.2) {
      return { success: false, message: `Insufficient credits for fuel (${quote.fuelCost.toLocaleString()} © required).` };
    }

    const partialCost = Math.min(ship.credits, Math.ceil(affordableLY * quote.fuelUnitPrice));
    playerShipService.setShip({
      ...ship,
      fuel: Math.min(ship.maxFuel, Number((ship.fuel + affordableLY).toFixed(2))),
      credits: ship.credits - partialCost,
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
      return {
        success: true,
        message: `Hull repaired (+${quote.hullNeeded} integrity) for ${quote.repairCost.toLocaleString()} ©.`,
      };
    }

    const affordableHull = Math.floor(ship.credits / quote.repairUnitPrice);
    if (affordableHull <= 0) {
      return { success: false, message: `Insufficient credits for hull repairs (${quote.repairCost.toLocaleString()} © required).` };
    }

    const cost = affordableHull * quote.repairUnitPrice;
    playerShipService.setShip({
      ...ship,
      hull: Math.min(ship.maxHull, ship.hull + affordableHull),
      credits: ship.credits - cost,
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
      return { success: false, message: `Insufficient credits to purchase ${count} missile(s) (${cost.toLocaleString()} ©).` };
    }

    playerShipService.setShip({
      ...ship,
      missiles: (ship.missiles || 0) + count,
      credits: ship.credits - cost,
    });
    return {
      success: true,
      message: `Loaded ${count} Homing Missile${count > 1 ? 's' : ''} for ${cost.toLocaleString()} ©.`,
    };
  }

  public payLegalFines(system: StarSystem): ServiceResult {
    const profile = planetStationGenerator.getSystemProfile(system);
    if (!profile.primaryStation.services.legalOffice) {
      return { success: false, message: 'No GalCop Legal Office operates in Anarchy space.' };
    }
    const result = commanderService.payFines();
    if (result.success) {
      return {
        success: true,
        message: `Paid ${result.paid.toLocaleString()} © in GalCop fines. Legal record restored to Clean.`,
      };
    }
    return { success: false, message: result.error || 'Could not process fine payment.' };
  }
}

export const stationService = new StationService();
