/**
 * Commander Data Model & Progression System
 * Ported from read-only-backup/src/game/models/Commander.txt
 */

export enum CombatRating {
  HARMLESS = 'Harmless',
  MOSTLY_HARMLESS = 'Mostly Harmless',
  POOR = 'Poor',
  AVERAGE = 'Average',
  ABOVE_AVERAGE = 'Above Average',
  COMPETENT = 'Competent',
  DANGEROUS = 'Dangerous',
  DEADLY = 'Deadly',
  ELITE = 'Elite'
}

export interface CombatRatingThreshold {
  rating: CombatRating;
  killsRequired: number;
  color: string;
}

export const COMBAT_RATING_TIERS: readonly CombatRatingThreshold[] = [
  { rating: CombatRating.HARMLESS, killsRequired: 0, color: 'text-gray-300' },
  { rating: CombatRating.MOSTLY_HARMLESS, killsRequired: 3, color: 'text-emerald-300' },
  { rating: CombatRating.POOR, killsRequired: 8, color: 'text-teal-300' },
  { rating: CombatRating.AVERAGE, killsRequired: 16, color: 'text-cyan-300' },
  { rating: CombatRating.ABOVE_AVERAGE, killsRequired: 30, color: 'text-sky-300' },
  { rating: CombatRating.COMPETENT, killsRequired: 55, color: 'text-blue-400' },
  { rating: CombatRating.DANGEROUS, killsRequired: 95, color: 'text-amber-400' },
  { rating: CombatRating.DEADLY, killsRequired: 160, color: 'text-orange-400' },
  { rating: CombatRating.ELITE, killsRequired: 250, color: 'text-yellow-300' },
];

export type LegalStatusType = 'Clean' | 'Offender' | 'Fugitive' | 'Public Enemy';

export interface Achievement {
  id: string;
  title: string;
  description: string;
  category: 'Combat' | 'Trading' | 'Exploration' | 'Special';
  unlockedAt?: number;
}

export const ACHIEVEMENT_CATALOG: readonly Omit<Achievement, 'unlockedAt'>[] = [
  { id: 'first_blood', title: 'First Contact', description: 'Destroy your first hostile vessel.', category: 'Combat' },
  { id: 'pirate_scourge', title: 'Pirate Scourge', description: 'Eliminate 10 pirate vessels.', category: 'Combat' },
  { id: 'competent_pilot', title: 'Competent Commander', description: 'Reach Combat Rating: Competent.', category: 'Combat' },
  { id: 'first_trade', title: 'Merchant License', description: 'Complete your first commodity trade.', category: 'Trading' },
  { id: 'profit_10k', title: 'Free Trader', description: 'Earn 10,000 © in cumulative trade profit.', category: 'Trading' },
  { id: 'market_maker', title: 'Market Maker', description: 'Execute a Market Manipulation operation.', category: 'Trading' },
  { id: 'explorer_5', title: 'Star Hopper', description: 'Visit 5 distinct star systems.', category: 'Exploration' },
  { id: 'galactic_voyager', title: 'Galactic Voyager', description: 'Cross into a new Galaxy using a Galactic Hyperdrive.', category: 'Exploration' },
  { id: 'mission_runner', title: 'Contractor', description: 'Complete 3 station contracts.', category: 'Special' },
  { id: 'constrictor_hunter', title: 'Constrictor Hunter', description: 'Complete the Frontier Chronicles storyline.', category: 'Special' },
];

export interface CommanderData {
  name: string;
  createdAt: number;
  galaxyIndex: number;
  combatRating: CombatRating;
  score: number;
  legalStatus: LegalStatusType;
  bountyOwed: number; // Credits fine/bounty on player's head
  kills: {
    pirates: number;
    police: number;
    traders: number;
    special: number;
  };
  bountiesEarned: number;
  finesPaid: number;
  tradesCompleted: number;
  totalTradeProfit: number;
  totalCargoTraded: number;
  manipulationsExecuted: number;
  missionsCompleted: number;
  missionsFailed: number;
  completedStorylineSteps: string[];
  visitedSystems: string[]; // `${galaxyIndex}:${systemId}`
  factionReputation: Record<string, number>; // -100 to +100
  unlockedAchievements: Record<string, number>; // id -> timestamp
}

export function createDefaultCommander(name: string = 'Commander Jameson'): CommanderData {
  return {
    name,
    createdAt: Date.now(),
    galaxyIndex: 0,
    combatRating: CombatRating.HARMLESS,
    score: 0,
    legalStatus: 'Clean',
    bountyOwed: 0,
    kills: {
      pirates: 0,
      police: 0,
      traders: 0,
      special: 0,
    },
    bountiesEarned: 0,
    finesPaid: 0,
    tradesCompleted: 0,
    totalTradeProfit: 0,
    totalCargoTraded: 0,
    manipulationsExecuted: 0,
    missionsCompleted: 0,
    missionsFailed: 0,
    completedStorylineSteps: [],
    visitedSystems: ['0:7'], // Lave in Galaxy 1
    factionReputation: {
      'GalCop Federal Authority': 10,
      'Free Traders Guild': 15,
      'Corporate Consortium': 0,
      'Frontier Syndicate': -10,
    },
    unlockedAchievements: {},
  };
}

export function computeCombatRating(kills: CommanderData['kills']): {
  current: CombatRatingThreshold;
  next: CombatRatingThreshold | null;
  totalKills: number;
  progressPercent: number;
} {
  const totalKills = kills.pirates + kills.police + kills.traders + kills.special * 3;
  let currentIndex = 0;
  for (let i = 0; i < COMBAT_RATING_TIERS.length; i++) {
    if (totalKills >= COMBAT_RATING_TIERS[i].killsRequired) {
      currentIndex = i;
    }
  }
  const current = COMBAT_RATING_TIERS[currentIndex];
  const next = COMBAT_RATING_TIERS[currentIndex + 1] || null;
  let progressPercent = 100;
  if (next) {
    const span = next.killsRequired - current.killsRequired;
    progressPercent = Math.min(100, Math.round(((totalKills - current.killsRequired) / Math.max(1, span)) * 100));
  }
  return { current, next, totalKills, progressPercent };
}

export function deriveLegalStatus(bountyOwed: number): LegalStatusType {
  if (bountyOwed <= 0) return 'Clean';
  if (bountyOwed < 1000) return 'Offender';
  if (bountyOwed < 5000) return 'Fugitive';
  return 'Public Enemy';
}
