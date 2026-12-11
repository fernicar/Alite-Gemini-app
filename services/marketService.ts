import { StarSystem, MarketGood, Ship } from '../types';
import { COMMODITIES } from '../data/commodities';
import { playerShipService } from './playerShipService';
import { commanderService } from './commanderService';
import { advancedMarketPricing, MarketShock } from '../src/game/procedural/AdvancedMarketPricing';
import { getGalaxy, getDistanceLY } from './galaxyService';
import { ledgerService, TradeLogEntry } from './ledgerService';

export type { TradeLogEntry };

export interface ArbitrageDeal {
  commodity: string;
  buyPrice: number;
  sellSystemId: number;
  sellSystemName: string;
  sellPrice: number;
  profitPerUnit: number;
  distanceLY: number;
  risk: 'Low' | 'Medium' | 'High';
  inJumpRange: boolean;
}

export type ManipulationStrategy = 'FOMENT_DEMAND' | 'STOCKPILE' | 'DUMP' | 'BOYCOTT';

export interface ManipulationOutcome {
  success: boolean;
  message: string;
  priceDeltaPct?: number;
  fine?: number;
}

const marketDataCache = new Map<string, MarketGood[]>();

class MarketService {
  private getCacheKey(system: StarSystem): string {
    return `${system.galaxyIndex ?? 0}:${system.id}`;
  }

  public getSystemShocks(system: StarSystem): MarketShock[] {
    advancedMarketPricing.ensureSystemEvent(system);
    return advancedMarketPricing.getSystemShocks(system.id);
  }

  public getGalacticNews(systems: StarSystem[]): MarketShock[] {
    // Seed a handful of nearby systems so the galactic news feed is lively
    systems.slice(0, 12).forEach(s => advancedMarketPricing.ensureSystemEvent(s));
    return advancedMarketPricing.getAllActiveShocks().slice(0, 6);
  }

  public getMarketData(system: StarSystem): MarketGood[] {
    const key = this.getCacheKey(system);
    advancedMarketPricing.ensureSystemEvent(system);

    if (marketDataCache.has(key)) {
      return marketDataCache.get(key)!;
    }

    const market: MarketGood[] = COMMODITIES.map(commodity => {
      const calc = advancedMarketPricing.calculatePrice(commodity, system);
      const sellPrice = Math.max(1, Math.round(calc.marketPrice * 0.92));
      const buyPrice = Math.max(2, Math.round(calc.marketPrice * 1.08));

      // Generate deterministic short price history leading to current price
      const history: number[] = [];
      for (let step = 4; step >= 1; step--) {
        const wave = Math.sin((system.id + 1) * 1.3 + step * 0.9 + commodity.basePrice * 0.05);
        history.push(Math.max(1, Math.round(calc.marketPrice * (1 + wave * 0.08))));
      }
      history.push(calc.marketPrice);

      const first = history[0];
      const deltaPct = (calc.marketPrice - first) / Math.max(1, first);
      const trend: MarketGood['trend'] =
        deltaPct > 0.04 ? 'BULLISH' : deltaPct < -0.04 ? 'BEARISH' : 'STABLE';

      return {
        name: commodity.name,
        category: commodity.category,
        quantity: calc.quantity,
        buyPrice,
        sellPrice,
        weight: commodity.weight,
        basePrice: commodity.basePrice,
        trend,
        priceHistory: history,
        demandLevel: calc.demandLevel,
        supplyLevel: calc.supplyLevel,
        illegal: commodity.illegal,
      };
    });

    marketDataCache.set(key, market);
    return market;
  }

  public refreshSystemMarket(system: StarSystem): MarketGood[] {
    marketDataCache.delete(this.getCacheKey(system));
    return this.getMarketData(system);
  }

  private adjustPrice(marketItem: MarketGood, quantityChange: number): MarketGood {
    const newQuantity = Math.max(0, marketItem.quantity + quantityChange);
    const priceElasticity = 0.08;
    const relativeChange = -quantityChange / (marketItem.quantity + 10);
    const priceChangeFactor = Math.max(0.75, Math.min(1.35, 1 + relativeChange * priceElasticity));

    const newBuyPrice = Math.max(2, Math.round(marketItem.buyPrice * priceChangeFactor));
    const newSellPrice = Math.max(1, Math.round(marketItem.sellPrice * priceChangeFactor));
    const mid = Math.round((newBuyPrice + newSellPrice) / 2);
    const nextHistory = [...(marketItem.priceHistory || [mid]), mid].slice(-8);
    const trend: MarketGood['trend'] =
      newBuyPrice > marketItem.buyPrice ? 'BULLISH' : newBuyPrice < marketItem.buyPrice ? 'BEARISH' : 'STABLE';

    return {
      ...marketItem,
      quantity: newQuantity,
      buyPrice: newBuyPrice,
      sellPrice: newSellPrice,
      priceHistory: nextHistory,
      trend,
    };
  }

  public buyCommodity(
    system: StarSystem,
    commodityName: string,
    quantity: number
  ): { success: boolean; market?: MarketGood[]; error?: string } {
    if (quantity <= 0) return { success: false, error: 'Quantity must be positive.' };
    const ship = playerShipService.getShip();
    const market = this.getMarketData(system);
    const selectedCommodity = market.find(c => c.name === commodityName);
    if (!selectedCommodity) return { success: false, error: 'Commodity not found in this market.' };

    const commodityInfo = COMMODITIES.find(c => c.name === selectedCommodity.name);
    if (!commodityInfo) return { success: false, error: 'Commodity data not found.' };

    const totalPrice = selectedCommodity.buyPrice * quantity;
    const totalWeight = commodityInfo.weight * quantity;
    const currentWeight = ship.cargo.reduce((acc, item) => acc + item.quantity * item.weight, 0);

    if (ship.credits < totalPrice) return { success: false, error: 'Insufficient credits.' };
    if (currentWeight + totalWeight > ship.cargoCapacity + 0.001) {
      return { success: false, error: 'Insufficient cargo space.' };
    }
    if (quantity > selectedCommodity.quantity) {
      return { success: false, error: 'Station does not have enough stock.' };
    }

    const newCargo = ship.cargo.map(item => ({ ...item }));
    const existingItem = newCargo.find(item => item.name === selectedCommodity.name);
    if (existingItem) {
      const prevQty = existingItem.quantity;
      const prevAvg = existingItem.avgPurchasePrice ?? selectedCommodity.buyPrice;
      existingItem.quantity += quantity;
      existingItem.avgPurchasePrice = Math.round(
        (prevAvg * prevQty + selectedCommodity.buyPrice * quantity) / existingItem.quantity
      );
    } else {
      newCargo.push({
        name: selectedCommodity.name,
        quantity,
        weight: commodityInfo.weight,
        avgPurchasePrice: selectedCommodity.buyPrice,
      });
    }

    const newShipState: Ship = {
      ...ship,
      credits: ship.credits - totalPrice,
      cargo: newCargo,
    };
    playerShipService.setShip(newShipState);

    const newMarketData = market.map(item =>
      item.name === commodityName ? this.adjustPrice(item, -quantity) : item
    );
    marketDataCache.set(this.getCacheKey(system), newMarketData);

    ledgerService.record({
      systemId: system.id,
      systemName: system.name,
      type: 'BUY',
      category: 'MARKET',
      creditDelta: -totalPrice,
      commodity: commodityName,
      detail: `${quantity}x @ ${selectedCommodity.buyPrice.toLocaleString()} ©`,
      quantity,
      pricePerUnit: selectedCommodity.buyPrice,
      totalValue: totalPrice,
    });

    commanderService.recordTrade(quantity, 0);

    // Contraband warning on high-security systems
    if (commodityInfo.illegal && (system.government === 'Alliance' || system.government === 'Democracy')) {
      if (Math.random() < 0.25) {
        commanderService.addOffense(250, `Station customs flagged purchase of ${commodityName}`);
      }
    }

    return { success: true, market: newMarketData };
  }

  public sellCommodity(
    system: StarSystem,
    commodityName: string,
    quantity: number
  ): { success: boolean; market?: MarketGood[]; error?: string; profit?: number } {
    if (quantity <= 0) return { success: false, error: 'Quantity must be positive.' };
    const ship = playerShipService.getShip();
    const market = this.getMarketData(system);
    const selectedCommodity = market.find(c => c.name === commodityName);
    if (!selectedCommodity) return { success: false, error: 'This station does not trade this commodity.' };

    const cargoItem = ship.cargo.find(item => item.name === commodityName);
    if (!cargoItem || quantity > cargoItem.quantity) {
      return { success: false, error: "You don't have enough to sell." };
    }

    const totalPrice = selectedCommodity.sellPrice * quantity;
    const costBasis = (cargoItem.avgPurchasePrice ?? selectedCommodity.basePrice ?? selectedCommodity.sellPrice) * quantity;
    const profit = totalPrice - costBasis;

    const newCargo = ship.cargo
      .map(item => {
        if (item.name === selectedCommodity.name) {
          return { ...item, quantity: item.quantity - quantity };
        }
        return item;
      })
      .filter(item => item.quantity > 0);

    const newShipState: Ship = {
      ...ship,
      credits: ship.credits + totalPrice,
      cargo: newCargo,
    };
    playerShipService.setShip(newShipState);

    const newMarketData = market.map(item =>
      item.name === commodityName ? this.adjustPrice(item, quantity) : item
    );
    marketDataCache.set(this.getCacheKey(system), newMarketData);

    ledgerService.record({
      systemId: system.id,
      systemName: system.name,
      type: 'SELL',
      category: 'MARKET',
      creditDelta: totalPrice,
      commodity: commodityName,
      detail: `${quantity}x @ ${selectedCommodity.sellPrice.toLocaleString()} ©`,
      quantity,
      pricePerUnit: selectedCommodity.sellPrice,
      totalValue: totalPrice,
      profit,
    });

    commanderService.recordTrade(quantity, profit);

    return { success: true, market: newMarketData, profit };
  }

  public getTradeHistory(): TradeLogEntry[] {
    return ledgerService.getEntries();
  }

  public getArbitrageOpportunities(currentSystem: StarSystem, maxFuelRange: number): ArbitrageDeal[] {
    const galaxy = getGalaxy(currentSystem.galaxyIndex ?? 0);
    const localMarket = this.getMarketData(currentSystem);

    const neighbors = galaxy
      .filter(s => s.id !== currentSystem.id)
      .map(s => ({ system: s, distLY: getDistanceLY(currentSystem, s) }))
      .filter(entry => entry.distLY <= Math.max(8, maxFuelRange + 1.5))
      .sort((a, b) => a.distLY - b.distLY)
      .slice(0, 12);

    const deals: ArbitrageDeal[] = [];
    for (const neighbor of neighbors) {
      const targetMarket = this.getMarketData(neighbor.system);
      for (const localGood of localMarket) {
        if (localGood.quantity < 5) continue;
        const remoteGood = targetMarket.find(g => g.name === localGood.name);
        if (!remoteGood) continue;
        const profitPerUnit = remoteGood.sellPrice - localGood.buyPrice;
        if (profitPerUnit >= 25) {
          const risk: ArbitrageDeal['risk'] =
            localGood.illegal || neighbor.system.government === 'Anarchy'
              ? 'High'
              : neighbor.system.government === 'Feudal'
              ? 'Medium'
              : 'Low';
          deals.push({
            commodity: localGood.name,
            buyPrice: localGood.buyPrice,
            sellSystemId: neighbor.system.id,
            sellSystemName: neighbor.system.name,
            sellPrice: remoteGood.sellPrice,
            profitPerUnit,
            distanceLY: neighbor.distLY,
            risk,
            inJumpRange: neighbor.distLY <= maxFuelRange,
          });
        }
      }
    }

    return deals.sort((a, b) => b.profitPerUnit - a.profitPerUnit).slice(0, 10);
  }

  public executeMarketManipulation(
    system: StarSystem,
    commodityName: string,
    strategy: ManipulationStrategy
  ): ManipulationOutcome {
    const ship = playerShipService.getShip();
    const costMap: Record<ManipulationStrategy, { cost: number; mult: number; risk: number; label: string }> = {
      FOMENT_DEMAND: { cost: 1500, mult: 1.24, risk: 0.25, label: 'Fomented local buyer rumors' },
      STOCKPILE: { cost: 2500, mult: 1.32, risk: 0.3, label: 'Quietly locked down station supply' },
      DUMP: { cost: 1200, mult: 0.76, risk: 0.2, label: 'Flooded station exchange with sell orders' },
      BOYCOTT: { cost: 1800, mult: 0.72, risk: 0.35, label: 'Organized merchant boycott' },
    };

    const cfg = costMap[strategy];
    if (ship.credits < cfg.cost) {
      return { success: false, message: `Insufficient capital. Requires ${cfg.cost.toLocaleString()} ©.` };
    }

    playerShipService.setShip({ ...ship, credits: ship.credits - cfg.cost });
    advancedMarketPricing.applyManipulationModifier(system.id, commodityName, cfg.mult);
    this.refreshSystemMarket(system);

    const securityFactor = system.government === 'Anarchy' ? 0.1 : system.government === 'Corporate' ? 1.2 : 0.8;
    const detected = Math.random() < cfg.risk * securityFactor;
    const fine = detected ? Math.round(cfg.cost * 0.45) : 0;

    commanderService.recordMarketManipulation(detected ? -8 : 3, fine);
    ledgerService.record({
      systemId: system.id,
      systemName: system.name,
      type: 'OPS',
      category: 'MARKET',
      creditDelta: -cfg.cost,
      commodity: `Market Op: ${commodityName}`,
      detail: detected
        ? `${cfg.label} (SEC cited +${fine.toLocaleString()} ©)`
        : cfg.label,
      quantity: 1,
      pricePerUnit: cfg.cost,
      totalValue: cfg.cost,
    });

    const pct = Math.round((cfg.mult - 1) * 100);
    return {
      success: true,
      priceDeltaPct: pct,
      fine,
      message: detected
        ? `${cfg.label} (${pct > 0 ? '+' : ''}${pct}% price shift on ${commodityName}), but Station SEC fined you ${fine.toLocaleString()} ©.`
        : `${cfg.label}! ${commodityName} prices shifted by ${pct > 0 ? '+' : ''}${pct}% with zero regulatory blowback.`,
    };
  }
}

export const marketService = new MarketService();
