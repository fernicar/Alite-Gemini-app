/**
 * Trade Route Generation System
 * Ported from read-only-backup/src/game/procedural/TradeRouteGenerator.txt
 */

import { StarSystem } from '../../../types';
import { NameGenerator } from './NameGenerator';
import { SeededRandomGenerator } from './SeededRandomGenerator';
import { getDistanceLY } from '../../../services/galaxyService';

export enum TradeRouteType {
  STANDARD = 'Standard Trade Route',
  HIGH_VOLUME = 'High Volume Route',
  SMUGGLER = 'Smuggler Route',
  BULK_CARGO = 'Bulk Cargo Route',
  LUXURY = 'Luxury Route',
  TECH_CORRIDOR = 'High-Tech Corridor'
}

export interface TradeRouteData {
  id: string;
  name: string;
  type: TradeRouteType;
  startSystemId: number;
  endSystemId: number;
  startSystemName: string;
  endSystemName: string;
  distanceLY: number;
  riskLevel: number; // 0-100
  profitRating: 'Low' | 'Moderate' | 'Good' | 'Excellent' | 'Extreme';
  estimatedProfitPerTonne: number;
  recommendedGoods: string[];
  piracyRisk: number;
}

export class TradeRouteGenerator {
  private routeCache = new Map<string, TradeRouteData[]>();

  public generateGalaxyTradeRoutes(systems: StarSystem[], galaxyIndex: number = 0): TradeRouteData[] {
    const cacheKey = `galaxy_${galaxyIndex}_${systems.length}`;
    const cached = this.routeCache.get(cacheKey);
    if (cached) return cached;

    const random = new SeededRandomGenerator(`trade_routes_${galaxyIndex}`);
    const nameGen = new NameGenerator(`trade_names_${galaxyIndex}`);
    const routes: TradeRouteData[] = [];
    const seen = new Set<string>();

    for (let i = 0; i < systems.length; i++) {
      const a = systems[i];
      // Evaluate nearby neighbors within standard Cobra 7.0 LY jump range
      const candidates: Array<{ sys: StarSystem; distLY: number; score: number }> = [];
      for (let j = 0; j < systems.length; j++) {
        if (i === j) continue;
        const b = systems[j];
        const distLY = getDistanceLY(a, b);
        if (distLY > 7.0 || distLY < 0.4) continue;

        let score = 0.4;
        if (a.economy !== b.economy) score += 0.35;
        const techDiff = Math.abs(a.techLevel - b.techLevel);
        if (techDiff >= 2) score += 0.15;
        if (distLY < 4.5) score += 0.1;

        candidates.push({ sys: b, distLY, score });
      }

      candidates.sort((x, y) => y.score - x.score);
      // Keep top 2 best routes per system so the galaxy map stays clean and meaningful
      for (const cand of candidates.slice(0, 2)) {
        const b = cand.sys;
        const pairKey = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`;
        if (seen.has(pairKey)) continue;
        seen.add(pairKey);

        const type = this.determineRouteType(a, b, random);
        const recommendedGoods = this.getRecommendedGoods(a, b, type);
        const piracyRisk = this.calculatePiracyRisk(a, b, type);
        const riskLevel = Math.min(100, Math.round(piracyRisk + cand.distLY * 3));
        const { profitRating, profitPerT } = this.calculateProfit(a, b, type, cand.distLY);

        routes.push({
          id: `route_${galaxyIndex}_${pairKey}`,
          name: nameGen.generateTradeRouteName(a.name, b.name),
          type,
          startSystemId: a.id,
          endSystemId: b.id,
          startSystemName: a.name,
          endSystemName: b.name,
          distanceLY: Number(cand.distLY.toFixed(1)),
          riskLevel,
          profitRating,
          estimatedProfitPerTonne: profitPerT,
          recommendedGoods,
          piracyRisk,
        });
      }
    }

    this.routeCache.set(cacheKey, routes);
    return routes;
  }

  public getRoutesForSystem(systems: StarSystem[], systemId: number, galaxyIndex: number = 0): TradeRouteData[] {
    const all = this.generateGalaxyTradeRoutes(systems, galaxyIndex);
    return all
      .filter(r => r.startSystemId === systemId || r.endSystemId === systemId)
      .sort((a, b) => b.estimatedProfitPerTonne - a.estimatedProfitPerTonne);
  }

  private determineRouteType(a: StarSystem, b: StarSystem, rand: SeededRandomGenerator): TradeRouteType {
    if (a.government === 'Anarchy' || b.government === 'Anarchy') {
      if (rand.next() < 0.55) return TradeRouteType.SMUGGLER;
    }
    if (a.economy === 'High-Tech' || b.economy === 'High-Tech') return TradeRouteType.TECH_CORRIDOR;
    if (a.economy === 'Tourism' || b.economy === 'Tourism') return TradeRouteType.LUXURY;
    if (a.economy === 'Mining' || b.economy === 'Mining') return TradeRouteType.BULK_CARGO;
    if (a.economy === 'Industrial' && b.economy === 'Industrial') return TradeRouteType.HIGH_VOLUME;
    return TradeRouteType.STANDARD;
  }

  private getRecommendedGoods(a: StarSystem, b: StarSystem, type: TradeRouteType): string[] {
    if (type === TradeRouteType.SMUGGLER) return ['Narcotics', 'Hand Weapons', 'Slaves', 'Battle Armor'];
    if (type === TradeRouteType.TECH_CORRIDOR) return ['Computers', 'Microchips', 'AI Cores', 'Robots'];
    if (type === TradeRouteType.LUXURY) return ['Luxury Goods', 'Liquor', 'Furs', 'Gem-stones'];
    if (type === TradeRouteType.BULK_CARGO) return ['Minerals', 'Ore', 'Alloys', 'Machinery'];
    if (a.economy === 'Agricultural' || b.economy === 'Agricultural') return ['Food Rations', 'Grain', 'Textiles', 'Machinery'];
    return ['Food Rations', 'Polymers', 'Machine Parts'];
  }

  private calculatePiracyRisk(a: StarSystem, b: StarSystem, type: TradeRouteType): number {
    let risk = 15;
    if (a.government === 'Anarchy' || b.government === 'Anarchy') risk += 45;
    else if (a.government === 'Feudal' || b.government === 'Feudal') risk += 20;
    if (type === TradeRouteType.SMUGGLER) risk += 25;
    if (type === TradeRouteType.LUXURY) risk += 15;
    return Math.min(95, risk);
  }

  private calculateProfit(a: StarSystem, b: StarSystem, type: TradeRouteType, distLY: number): {
    profitRating: TradeRouteData['profitRating'];
    profitPerT: number;
  } {
    let base = 25 + Math.abs(a.techLevel - b.techLevel) * 14 + distLY * 8;
    if (a.economy !== b.economy) base *= 1.35;
    if (type === TradeRouteType.SMUGGLER) base *= 1.9;
    if (type === TradeRouteType.TECH_CORRIDOR) base *= 1.5;
    if (type === TradeRouteType.LUXURY) base *= 1.4;

    const profitPerT = Math.round(base);
    let profitRating: TradeRouteData['profitRating'] = 'Moderate';
    if (profitPerT >= 260) profitRating = 'Extreme';
    else if (profitPerT >= 180) profitRating = 'Excellent';
    else if (profitPerT >= 110) profitRating = 'Good';
    else if (profitPerT < 60) profitRating = 'Low';

    return { profitRating, profitPerT };
  }
}

export const tradeRouteGenerator = new TradeRouteGenerator();
