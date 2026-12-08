/**
 * Enhanced Market Price Calculation Algorithms
 * Ported from read-only-backup/src/game/procedural/AdvancedMarketPricing.txt
 */

import { StarSystem, Commodity } from '../../../types';
import { MarketRandom } from './SeededRandomGenerator';

export interface MarketShock {
  id: string;
  systemId: number;
  type: 'war' | 'shortage' | 'surplus' | 'boom' | 'discovery' | 'embargo';
  title: string;
  description: string;
  affectedCategories: string[];
  priceMultiplier: number; // e.g., 1.45 for shortage, 0.72 for surplus
  quantityMultiplier: number;
  expiresAt: number;
}

export interface PriceFactorBreakdown {
  base: number;
  economy: number;
  government: number;
  technology: number;
  shock: number;
  manipulation: number;
}

export class AdvancedMarketPricing {
  private shocksBySystem = new Map<number, MarketShock[]>();
  private manipulationModifiers = new Map<string, number>(); // `${systemId}:${goodName}` -> multiplier

  public getSystemShocks(systemId: number): MarketShock[] {
    const now = Date.now();
    const list = (this.shocksBySystem.get(systemId) || []).filter(s => s.expiresAt > now);
    this.shocksBySystem.set(systemId, list);
    return list;
  }

  public getAllActiveShocks(): MarketShock[] {
    const now = Date.now();
    const all: MarketShock[] = [];
    this.shocksBySystem.forEach((shocks, sysId) => {
      const valid = shocks.filter(s => s.expiresAt > now);
      this.shocksBySystem.set(sysId, valid);
      all.push(...valid);
    });
    return all;
  }

  public ensureSystemEvent(system: StarSystem): MarketShock | null {
    const existing = this.getSystemShocks(system.id);
    if (existing.length > 0) return existing[0];

    const rand = new MarketRandom(`shock_${system.galaxyIndex ?? 0}_${system.id}_${Math.floor(Date.now() / 600000)}`);
    if (rand.next() > 0.42) return null; // ~42% of systems have an active local economic bulletin

    const templates: Array<Omit<MarketShock, 'id' | 'systemId' | 'expiresAt'>> = [
      {
        type: 'shortage',
        title: `${system.name} Supply Shortage`,
        description: `Disrupted freighter lanes have driven up prices for Consumer Goods across ${system.name}.`,
        affectedCategories: ['Consumer Goods'],
        priceMultiplier: 1.38,
        quantityMultiplier: 0.55,
      },
      {
        type: 'boom',
        title: `Industrial Boom in ${system.name}`,
        description: `Rapid orbital expansion has created surging demand for Industrial Goods and Raw Materials.`,
        affectedCategories: ['Industrial Goods', 'Raw Materials'],
        priceMultiplier: 1.32,
        quantityMultiplier: 0.7,
      },
      {
        type: 'discovery',
        title: `Rich Mineral Vein Discovered`,
        description: `Prospectors in ${system.name} flooded the station market with cheap Raw Materials.`,
        affectedCategories: ['Raw Materials'],
        priceMultiplier: 0.68,
        quantityMultiplier: 1.85,
      },
      {
        type: 'war',
        title: `Border Skirmishes Near ${system.name}`,
        description: `Security forces and mercenaries are paying top credits for Military hardware.`,
        affectedCategories: ['Military'],
        priceMultiplier: 1.48,
        quantityMultiplier: 0.5,
      },
      {
        type: 'surplus',
        title: `Tech Expo Surplus`,
        description: `Local fabricators are liquidating excess Technology stock at steep discounts.`,
        affectedCategories: ['Technology'],
        priceMultiplier: 0.74,
        quantityMultiplier: 1.6,
      },
      {
        type: 'embargo',
        title: `Luxury Tariff Spike`,
        description: `Customs crackdowns have sent Luxury prices soaring on ${system.name} Station.`,
        affectedCategories: ['Luxury'],
        priceMultiplier: 1.42,
        quantityMultiplier: 0.6,
      },
    ];

    const picked = rand.choice(templates);
    const shock: MarketShock = {
      ...picked,
      id: `shock_${system.id}_${Date.now()}`,
      systemId: system.id,
      expiresAt: Date.now() + 1000 * 60 * 30, // 30 minutes real time
    };
    this.shocksBySystem.set(system.id, [shock]);
    return shock;
  }

  public applyManipulationModifier(systemId: number, goodName: string, deltaMultiplier: number): void {
    const key = `${systemId}:${goodName}`;
    const current = this.manipulationModifiers.get(key) ?? 1.0;
    const next = Math.max(0.45, Math.min(2.2, current * deltaMultiplier));
    this.manipulationModifiers.set(key, next);
  }

  public getManipulationModifier(systemId: number, goodName: string): number {
    return this.manipulationModifiers.get(`${systemId}:${goodName}`) ?? 1.0;
  }

  public calculatePrice(commodity: Commodity, system: StarSystem): {
    marketPrice: number;
    quantity: number;
    demandLevel: number;
    supplyLevel: number;
    factors: PriceFactorBreakdown;
  } {
    const rand = new MarketRandom(`price_${system.galaxyIndex ?? 0}_${system.id}_${commodity.name}`);

    let economyMult = 1.0;
    let qtyMult = 1.0;

    switch (system.economy) {
      case 'Agricultural':
        if (commodity.category === 'Consumer Goods') { economyMult = 0.68; qtyMult = 2.1; }
        else if (commodity.category === 'Industrial Goods' || commodity.category === 'Technology') { economyMult = 1.38; qtyMult = 0.5; }
        break;
      case 'Industrial':
        if (commodity.category === 'Industrial Goods') { economyMult = 0.65; qtyMult = 2.3; }
        else if (commodity.category === 'Raw Materials') { economyMult = 1.32; qtyMult = 0.55; }
        else if (commodity.category === 'Consumer Goods') { economyMult = 1.18; qtyMult = 0.75; }
        break;
      case 'High-Tech':
        if (commodity.category === 'Technology') { economyMult = 0.62; qtyMult = 2.0; }
        else if (commodity.category === 'Industrial Goods') { economyMult = 1.25; qtyMult = 0.65; }
        else if (commodity.category === 'Raw Materials') { economyMult = 1.2; qtyMult = 0.6; }
        break;
      case 'Mining':
        if (commodity.category === 'Raw Materials') { economyMult = 0.60; qtyMult = 2.6; }
        else if (commodity.category === 'Industrial Goods') { economyMult = 1.42; qtyMult = 0.45; }
        else if (commodity.category === 'Consumer Goods') { economyMult = 1.25; qtyMult = 0.65; }
        break;
      case 'Refinery':
        if (commodity.category === 'Raw Materials') { economyMult = 1.35; qtyMult = 0.55; }
        else if (commodity.category === 'Industrial Goods') { economyMult = 0.78; qtyMult = 1.7; }
        break;
      case 'Tourism':
        if (commodity.category === 'Luxury') { economyMult = 1.35; qtyMult = 0.7; }
        else if (commodity.category === 'Consumer Goods') { economyMult = 0.9; qtyMult = 1.3; }
        break;
    }

    let govMult = 1.0;
    switch (system.government) {
      case 'Anarchy':
        if (commodity.category === 'Military' || commodity.illegal) { govMult = 0.78; qtyMult *= 1.6; }
        else if (commodity.category === 'Technology') { govMult = 1.28; qtyMult *= 0.6; }
        break;
      case 'Corporate':
        if (commodity.category === 'Industrial Goods' || commodity.category === 'Technology') govMult = 0.94;
        if (commodity.illegal) { govMult = 1.45; qtyMult *= 0.35; }
        break;
      case 'Democracy':
        govMult = 1.02;
        if (commodity.illegal) { govMult = 1.5; qtyMult *= 0.25; }
        break;
      case 'Alliance':
        govMult = 0.98;
        if (commodity.category === 'Military') govMult = 1.15;
        break;
      case 'Feudal':
        if (commodity.category === 'Military') govMult = 1.22;
        if (commodity.category === 'Luxury') govMult = 1.25;
        break;
    }

    let techMult = 1.0;
    if (commodity.category === 'Technology') {
      techMult = Math.max(0.65, 1.25 - system.techLevel * 0.04);
      qtyMult *= 0.7 + system.techLevel * 0.08;
    } else if (commodity.category === 'Raw Materials' || commodity.category === 'Consumer Goods') {
      techMult = 0.9 + system.techLevel * 0.025;
    }

    let shockMult = 1.0;
    const shocks = this.getSystemShocks(system.id);
    for (const shock of shocks) {
      if (shock.affectedCategories.includes(commodity.category)) {
        shockMult *= shock.priceMultiplier;
        qtyMult *= shock.quantityMultiplier;
      }
    }

    const manipMult = this.getManipulationModifier(system.id, commodity.name);
    const noise = 0.93 + rand.next() * 0.14;
    const finalPrice = Math.max(2, Math.round(commodity.basePrice * economyMult * govMult * techMult * shockMult * manipMult * noise));
    const popFactor = Math.min(2.5, 0.7 + Math.log10(Math.max(1000, system.population)) * 0.18);
    const quantity = Math.max(0, Math.round(65 * qtyMult * popFactor * (0.8 + rand.next() * 0.4)));

    const ratio = finalPrice / commodity.basePrice;
    const demandLevel = Math.max(10, Math.min(100, Math.round(ratio * 55)));
    const supplyLevel = Math.max(10, Math.min(100, Math.round((quantity / 120) * 65)));

    return {
      marketPrice: finalPrice,
      quantity,
      demandLevel,
      supplyLevel,
      factors: {
        base: commodity.basePrice,
        economy: economyMult,
        government: govMult,
        technology: techMult,
        shock: shockMult,
        manipulation: manipMult,
      },
    };
  }
}

export const advancedMarketPricing = new AdvancedMarketPricing();
