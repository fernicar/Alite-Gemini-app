/**
 * Commander Service - Manages persistent player progression, reputation, legal status, and achievements
 */

import {
  CommanderData,
  CombatRating,
  ACHIEVEMENT_CATALOG,
  createDefaultCommander,
  computeCombatRating,
  deriveLegalStatus,
} from '../src/game/models/Commander';
import { playerShipService } from './playerShipService';
import { ledgerService } from './ledgerService';

export interface CommanderEventNotice {
  id: string;
  title: string;
  detail: string;
  kind: 'achievement' | 'promotion' | 'bounty' | 'legal' | 'reputation';
  timestamp: number;
}

class CommanderService {
  private data: CommanderData;
  private subscribers: (() => void)[] = [];
  private recentNotices: CommanderEventNotice[] = [];

  constructor() {
    this.data = createDefaultCommander();
  }

  public subscribe(callback: () => void): () => void {
    this.subscribers.push(callback);
    return () => {
      this.subscribers = this.subscribers.filter(cb => cb !== callback);
    };
  }

  private notify() {
    this.subscribers.forEach(cb => cb());
  }

  private pushNotice(notice: Omit<CommanderEventNotice, 'id' | 'timestamp'>) {
    this.recentNotices = [
      { ...notice, id: `notice_${Date.now()}_${Math.random()}`, timestamp: Date.now() },
      ...this.recentNotices,
    ].slice(0, 8);
  }

  public getRecentNotices(): CommanderEventNotice[] {
    return this.recentNotices;
  }

  public clearNotices() {
    this.recentNotices = [];
    this.notify();
  }

  public getCommander(): CommanderData {
    return this.data;
  }

  public setCommander(data: CommanderData) {
    const merged = { ...createDefaultCommander(data.name), ...data };
    merged.legalStatus = deriveLegalStatus(merged.bountyOwed);
    merged.combatRating = computeCombatRating(merged.kills).current.rating;
    this.data = merged;
    this.syncLegalStatusToShip();
    this.notify();
  }

  public reset(name: string = 'Commander Jameson') {
    this.data = createDefaultCommander(name);
    this.recentNotices = [];
    this.syncLegalStatusToShip();
    this.notify();
  }

  public setName(name: string) {
    const clean = name.trim().slice(0, 28) || 'Commander Jameson';
    this.data = { ...this.data, name: clean };
    this.notify();
  }

  public setGalaxyIndex(galaxyIndex: number) {
    const nextIdx = ((galaxyIndex % 8) + 8) % 8;
    const changed = nextIdx !== this.data.galaxyIndex;
    this.data = { ...this.data, galaxyIndex: nextIdx };
    if (changed && nextIdx > 0) {
      this.unlockAchievement('galactic_voyager');
    }
    this.notify();
  }

  public recordSystemVisit(galaxyIndex: number, systemId: number) {
    const key = `${galaxyIndex}:${systemId}`;
    if (!this.data.visitedSystems.includes(key)) {
      this.data = {
        ...this.data,
        visitedSystems: [...this.data.visitedSystems, key],
        score: this.data.score + 15,
      };
      if (this.data.visitedSystems.length >= 5) {
        this.unlockAchievement('explorer_5');
      }
      this.notify();
    }
  }

  public hasVisitedSystem(galaxyIndex: number, systemId: number): boolean {
    return this.data.visitedSystems.includes(`${galaxyIndex}:${systemId}`);
  }

  public recordKill(
    npcType: 'Pirate' | 'Trader' | 'Police',
    bountyReward: number = 0,
    isSpecial: boolean = false,
    context?: { systemId?: number; systemName?: string; targetName?: string; shipType?: string }
  ): { bountyAwarded: number; fineAdded: number; promotedTo?: CombatRating } {
    const prevRating = this.data.combatRating;
    const kills = { ...this.data.kills };
    let bountyAwarded = 0;
    let fineAdded = 0;

    if (isSpecial) {
      kills.special += 1;
    }

    if (npcType === 'Pirate') {
      kills.pirates += 1;
      bountyAwarded = bountyReward > 0 ? bountyReward : 350;
      this.data.bountiesEarned += bountyAwarded;
      this.data.score += 50;
      this.adjustFactionReputationInternal('GalCop Federal Authority', 3);
      this.adjustFactionReputationInternal('Free Traders Guild', 2);
      this.adjustFactionReputationInternal('Frontier Syndicate', -4);

      const ship = playerShipService.getShip();
      playerShipService.setShip({ ...ship, credits: ship.credits + bountyAwarded });
      ledgerService.record({
        systemId: context?.systemId,
        systemName: context?.systemName || 'Deep Space',
        type: 'BOUNTY',
        category: 'CONTRACTS',
        creditDelta: bountyAwarded,
        commodity: context?.targetName ? `Bounty: ${context.targetName}` : 'Pirate Bounty',
        detail: context?.shipType
          ? `GalCop payout (${context.shipType} destroyed)`
          : 'GalCop pirate elimination payout',
        quantity: 1,
        pricePerUnit: bountyAwarded,
        totalValue: bountyAwarded,
      });
      this.pushNotice({
        kind: 'bounty',
        title: 'Bounty Claimed',
        detail: `+${bountyAwarded.toLocaleString()} © credited by GalCop for pirate elimination.`,
      });
    } else if (npcType === 'Trader') {
      kills.traders += 1;
      fineAdded = 800;
      this.data.bountyOwed += fineAdded;
      this.adjustFactionReputationInternal('Free Traders Guild', -12);
      this.adjustFactionReputationInternal('GalCop Federal Authority', -10);
      this.adjustFactionReputationInternal('Frontier Syndicate', 5);
      this.pushNotice({
        kind: 'legal',
        title: 'Criminal Offense',
        detail: `Destruction of civilian vessel. +${fineAdded} © GalCop bounty added.`,
      });
    } else if (npcType === 'Police') {
      kills.police += 1;
      fineAdded = 2500;
      this.data.bountyOwed += fineAdded;
      this.adjustFactionReputationInternal('GalCop Federal Authority', -25);
      this.adjustFactionReputationInternal('Frontier Syndicate', 10);
      this.pushNotice({
        kind: 'legal',
        title: 'Assault on GalCop Authority',
        detail: `Viper destroyed! +${fineAdded} © bounty added. Status escalated.`,
      });
    }

    const newLegal = deriveLegalStatus(this.data.bountyOwed);
    const ratingInfo = computeCombatRating(kills);

    this.data = {
      ...this.data,
      kills,
      combatRating: ratingInfo.current.rating,
      legalStatus: newLegal,
    };

    this.syncLegalStatusToShip();
    this.unlockAchievement('first_blood');
    if (kills.pirates >= 10) this.unlockAchievement('pirate_scourge');
    if (ratingInfo.current.killsRequired >= 55) this.unlockAchievement('competent_pilot');

    let promotedTo: CombatRating | undefined;
    if (ratingInfo.current.rating !== prevRating) {
      promotedTo = ratingInfo.current.rating;
      this.pushNotice({
        kind: 'promotion',
        title: 'Combat Rating Promotion!',
        detail: `GalCop Elite Federation recognizes you as: ${promotedTo}`,
      });
    }

    this.notify();
    return { bountyAwarded, fineAdded, promotedTo };
  }

  public addOffense(fineAmount: number, reason: string) {
    const newBounty = this.data.bountyOwed + Math.max(0, Math.round(fineAmount));
    const newLegal = deriveLegalStatus(newBounty);
    this.data = {
      ...this.data,
      bountyOwed: newBounty,
      legalStatus: newLegal,
    };
    this.syncLegalStatusToShip();
    this.pushNotice({
      kind: 'legal',
      title: 'GalCop Citation',
      detail: `${reason} (+${fineAmount.toLocaleString()} © fine)`,
    });
    this.notify();
  }

  public payFines(): { success: boolean; paid: number; error?: string } {
    if (this.data.bountyOwed <= 0) {
      return { success: false, paid: 0, error: 'Your legal record is already Clean.' };
    }
    const ship = playerShipService.getShip();
    if (ship.credits < this.data.bountyOwed) {
      return {
        success: false,
        paid: 0,
        error: `Insufficient credits. Need ${this.data.bountyOwed.toLocaleString()} © to clear your record.`,
      };
    }

    const paid = this.data.bountyOwed;
    playerShipService.setShip({
      ...ship,
      credits: ship.credits - paid,
      legalStatus: 'Clean',
    });

    this.data = {
      ...this.data,
      bountyOwed: 0,
      finesPaid: this.data.finesPaid + paid,
      legalStatus: 'Clean',
    };
    this.adjustFactionReputationInternal('GalCop Federal Authority', 5);
    this.notify();
    return { success: true, paid };
  }

  /**
   * Canonical Alite Escape Capsule effect: abandoning the ship's hull IR signature clears
   * GalCop police records and outstanding fines without paying credits.
   */
  public clearRecordByEscapePod() {
    if (this.data.bountyOwed <= 0 && this.data.legalStatus === 'Clean') return;
    this.data = {
      ...this.data,
      bountyOwed: 0,
      legalStatus: 'Clean',
    };
    this.syncLegalStatusToShip();
    this.pushNotice({
      kind: 'legal',
      title: 'Escape Capsule Recovery',
      detail: 'Hull IR signature lost — GalCop police record cleared to Clean.',
    });
    this.notify();
  }

  public recordTrade(quantity: number, estimatedProfit: number) {
    const nextProfit = this.data.totalTradeProfit + Math.round(estimatedProfit);
    this.data = {
      ...this.data,
      tradesCompleted: this.data.tradesCompleted + 1,
      totalCargoTraded: this.data.totalCargoTraded + quantity,
      totalTradeProfit: nextProfit,
      score: this.data.score + Math.max(2, Math.floor(Math.max(0, estimatedProfit) / 25)),
    };
    this.adjustFactionReputationInternal('Free Traders Guild', 1);
    this.unlockAchievement('first_trade');
    if (nextProfit >= 10000) this.unlockAchievement('profit_10k');
    this.notify();
  }

  public recordMarketManipulation(reputationImpact: number, fine: number) {
    this.data = {
      ...this.data,
      manipulationsExecuted: this.data.manipulationsExecuted + 1,
      score: this.data.score + 40,
    };
    this.adjustFactionReputationInternal('Corporate Consortium', reputationImpact);
    if (fine > 0) {
      this.addOffense(fine, 'SEC Market Manipulation Investigation');
    }
    this.unlockAchievement('market_maker');
    this.notify();
  }

  public recordMissionCompleted(faction?: string, repChange: number = 6, storylineStepId?: string) {
    const steps = storylineStepId && !this.data.completedStorylineSteps.includes(storylineStepId)
      ? [...this.data.completedStorylineSteps, storylineStepId]
      : this.data.completedStorylineSteps;

    this.data = {
      ...this.data,
      missionsCompleted: this.data.missionsCompleted + 1,
      completedStorylineSteps: steps,
      score: this.data.score + 120,
    };
    if (faction) {
      this.adjustFactionReputationInternal(faction, repChange);
    }
    if (this.data.missionsCompleted >= 3) {
      this.unlockAchievement('mission_runner');
    }
    if (storylineStepId === 'constrictor_hunt') {
      this.unlockAchievement('constrictor_hunter');
    }
    this.notify();
  }

  public recordMissionFailed(faction?: string) {
    this.data = {
      ...this.data,
      missionsFailed: this.data.missionsFailed + 1,
    };
    if (faction) {
      this.adjustFactionReputationInternal(faction, -8);
    }
    this.notify();
  }

  public adjustFactionReputation(faction: string, delta: number) {
    this.adjustFactionReputationInternal(faction, delta);
    this.notify();
  }

  private adjustFactionReputationInternal(faction: string, delta: number) {
    const current = this.data.factionReputation[faction] ?? 0;
    const clamped = Math.max(-100, Math.min(100, current + delta));
    this.data.factionReputation = {
      ...this.data.factionReputation,
      [faction]: clamped,
    };
  }

  public unlockAchievement(id: string) {
    if (this.data.unlockedAchievements[id]) return;
    const def = ACHIEVEMENT_CATALOG.find(a => a.id === id);
    if (!def) return;
    this.data = {
      ...this.data,
      score: this.data.score + 100,
      unlockedAchievements: {
        ...this.data.unlockedAchievements,
        [id]: Date.now(),
      },
    };
    this.pushNotice({
      kind: 'achievement',
      title: `Medal Unlocked: ${def.title}`,
      detail: def.description,
    });
  }

  private syncLegalStatusToShip() {
    const ship = playerShipService.getShip();
    if (ship && ship.legalStatus !== this.data.legalStatus) {
      playerShipService.setShip({ ...ship, legalStatus: this.data.legalStatus });
    }
  }
}

export const commanderService = new CommanderService();
