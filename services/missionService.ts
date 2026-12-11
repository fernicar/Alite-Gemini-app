/**
 * Mission Service - Procedural Contracts & Frontier Chronicles Storyline
 * Ported & unified with read-only-backup MissionFramework patterns
 */

import { Mission, StarSystem, NPC, CargoItem } from '../types';
import { playerShipService } from './playerShipService';
import { commanderService } from './commanderService';
import { getGalaxy, getDistanceLY } from './galaxyService';
import { SeededRandomGenerator } from '../src/game/procedural/SeededRandomGenerator';
import { getCommodityByName } from '../data/commodities';
import { ledgerService } from './ledgerService';

const PIRATE_NAMES = [
  '"One-Eye" Jack',
  'Silas "The Ghost" Kane',
  'Mara "Red Blade"',
  'Vex Thorne',
  'Korg the Breaker',
  'Sable Vane',
  'Captain Rourke',
];
const PIRATE_SHIP_TYPES = ['Viper', 'Cobra Mk III', 'Adder', 'Python'];

class MissionService {
  private activeMission: Mission | null = null;
  private availableMissions: Mission[] = [];
  private lastSystemKey: string = '';
  private subscribers: (() => void)[] = [];

  public subscribe(callback: () => void): () => void {
    this.subscribers.push(callback);
    return () => {
      this.subscribers = this.subscribers.filter(cb => cb !== callback);
    };
  }

  private notify() {
    this.subscribers.forEach(cb => cb());
  }

  public reset() {
    this.activeMission = null;
    this.availableMissions = [];
    this.lastSystemKey = '';
    this.notify();
  }

  public getActiveMission(): Mission | null {
    return this.activeMission;
  }

  public restoreActiveMission(mission: Mission | null) {
    this.activeMission = mission;
    this.notify();
  }

  public getAvailableMissions(system: StarSystem): Mission[] {
    const key = `${system.galaxyIndex ?? 0}:${system.id}`;
    if (this.availableMissions.length === 0 || this.lastSystemKey !== key) {
      this.lastSystemKey = key;
      this.generateMissions(system);
    }
    return this.availableMissions;
  }

  public refreshMissions(system: StarSystem): Mission[] {
    this.lastSystemKey = `${system.galaxyIndex ?? 0}:${system.id}`;
    this.generateMissions(system, Date.now());
    return this.availableMissions;
  }

  private pickNearbyDestination(system: StarSystem, rand: SeededRandomGenerator, maxLY: number = 6.5): { dest: StarSystem; distLY: number } {
    const galaxy = getGalaxy(system.galaxyIndex ?? 0);
    const candidates = galaxy
      .filter(s => s.id !== system.id)
      .map(s => ({ dest: s, distLY: getDistanceLY(system, s) }))
      .filter(item => item.distLY <= maxLY)
      .sort((a, b) => a.distLY - b.distLY);

    if (candidates.length > 0) {
      return rand.choice(candidates.slice(0, Math.min(8, candidates.length)));
    }
    const closest = galaxy
      .filter(s => s.id !== system.id)
      .map(s => ({ dest: s, distLY: getDistanceLY(system, s) }))
      .sort((a, b) => a.distLY - b.distLY)[0];
    return closest || { dest: system, distLY: 0 };
  }

  private buildStorylineMission(system: StarSystem, rand: SeededRandomGenerator): Mission | null {
    const completed = commanderService.getCommander().completedStorylineSteps;
    if (this.activeMission?.storylineId) return null;

    if (!completed.includes('intro_trade')) {
      const { dest, distLY } = this.pickNearbyDestination(system, rand, 6.2);
      const cargo: CargoItem = {
        name: 'Medical Supplies',
        quantity: 4,
        weight: getCommodityByName('Medical Supplies')?.weight ?? 1,
      };
      return {
        id: `story-intro-${system.id}`,
        title: '[CAMPAIGN I] Frontier Relief Courier',
        description: `GalCop Relief Corps requests urgent transport of 4t Medical Supplies from ${system.name} to ${dest.name} (${distLY.toFixed(1)} LY). Dock at ${dest.name} Station to complete delivery and unlock Chapter II.`,
        type: 'Storyline',
        difficulty: 'Easy',
        reward: 2400,
        reputationReward: 10,
        faction: 'GalCop Federal Authority',
        status: 'Available',
        systemId: system.id,
        destinationSystemId: dest.id,
        destinationSystemName: dest.name,
        cargoRequired: cargo,
        storylineId: 'intro_trade',
        storylineOrder: 1,
      };
    }

    if (!completed.includes('pirate_raiders')) {
      return {
        id: `story-raiders-${system.id}`,
        title: '[CAMPAIGN II] Break the Rimward Ambush',
        description: `Raiders operating out of the frontier have targeted merchant convoys around ${system.name}. Undock, destroy 3 hostile pirate vessels in ${system.name} space, and return to station to claim naval commendation.`,
        type: 'Storyline',
        difficulty: 'Medium',
        reward: 4500,
        reputationReward: 14,
        faction: 'GalCop Federal Authority',
        status: 'Available',
        systemId: system.id,
        requiredKills: 3,
        currentKills: 0,
        storylineId: 'pirate_raiders',
        storylineOrder: 2,
      };
    }

    if (!completed.includes('constrictor_hunt')) {
      const { dest, distLY } = this.pickNearbyDestination(system, rand, 6.8);
      return {
        id: `story-constrictor-${system.id}`,
        title: '[CAMPAIGN III] Hunt the Constrictor',
        description: `TOP SECRET: An experimental naval prototype, the "Constrictor", was stolen from orbital drydocks and tracked to ${dest.name} (${distLY.toFixed(1)} LY). Hyperspace to ${dest.name}, intercept and destroy the Constrictor, then dock anywhere to collect GalCop's elite bounty.`,
        type: 'Storyline',
        difficulty: 'Extreme',
        reward: 12000,
        reputationReward: 25,
        faction: 'GalCop Federal Authority',
        status: 'Available',
        systemId: dest.id,
        destinationSystemId: dest.id,
        destinationSystemName: dest.name,
        targetName: 'The Constrictor',
        targetShipType: 'Python',
        storylineId: 'constrictor_hunt',
        storylineOrder: 3,
      };
    }

    return null;
  }

  private generateMissions(system: StarSystem, salt: number = 0) {
    const rand = new SeededRandomGenerator(`missions_${system.galaxyIndex ?? 0}_${system.id}_${salt}`);
    const list: Mission[] = [];

    // 1. Storyline Campaign Mission (always shown at top if eligible)
    const story = this.buildStorylineMission(system, rand);
    if (story) list.push(story);

    // 2. Cross-system Freight Delivery
    const { dest: deliveryDest, distLY: deliveryDist } = this.pickNearbyDestination(system, rand, 6.5);
    const freightGood =
      system.economy === 'Industrial'
        ? 'Machinery'
        : system.economy === 'High-Tech'
        ? 'Computers'
        : system.economy === 'Mining'
        ? 'Minerals'
        : 'Food Rations';
    const freightQty = rand.nextInt(3, 6);
    list.push({
      id: `deliv-${system.id}-${deliveryDest.id}-${salt}`,
      title: `Cargo Charter: ${freightQty}t ${freightGood} to ${deliveryDest.name}`,
      description: `Free Traders Guild needs ${freightQty}t of ${freightGood} transported ${deliveryDist.toFixed(1)} LY to ${deliveryDest.name}. Cargo is loaded automatically upon contract acceptance.`,
      type: 'Delivery',
      difficulty: deliveryDist > 4.5 ? 'Medium' : 'Easy',
      reward: Math.round(900 + deliveryDist * 320 + freightQty * 110),
      reputationReward: 6,
      faction: 'Free Traders Guild',
      status: 'Available',
      systemId: system.id,
      destinationSystemId: deliveryDest.id,
      destinationSystemName: deliveryDest.name,
      cargoRequired: {
        name: freightGood,
        quantity: freightQty,
        weight: getCommodityByName(freightGood)?.weight ?? 1,
      },
    });

    // 3. Bounty Patrol (local system)
    const killsReq = system.government === 'Anarchy' ? 4 : 3;
    list.push({
      id: `patrol-${system.id}-${salt}`,
      title: `System Security Patrol (${killsReq} Hostiles)`,
      description: `Sweep the orbital lanes around ${system.name} and neutralize ${killsReq} pirate vessels. Dock back at ${system.name} Station once the quota is met.`,
      type: 'Bounty',
      difficulty: system.government === 'Anarchy' ? 'Hard' : 'Medium',
      reward: 1600 + killsReq * 550,
      reputationReward: 8,
      faction: 'GalCop Federal Authority',
      status: 'Available',
      systemId: system.id,
      requiredKills: killsReq,
      currentKills: 0,
    });

    // 4. Named Assassination Contract
    const targetPirate = rand.choice(PIRATE_NAMES);
    const targetShip = rand.choice(PIRATE_SHIP_TYPES);
    const inNearby = rand.next() < 0.5;
    const targetLoc = inNearby ? this.pickNearbyDestination(system, rand, 6.0) : { dest: system, distLY: 0 };
    list.push({
      id: `assassination-${system.id}-${targetLoc.dest.id}-${salt}`,
      title: `Wanted Dead: ${targetPirate}`,
      description: `Notorious raider ${targetPirate} (flying a modified ${targetShip}) has been spotted in ${targetLoc.dest.name}${inNearby ? ` (${targetLoc.distLY.toFixed(1)} LY away)` : ' space'}. Intercept and eliminate the target, then dock to claim the bounty.`,
      type: 'Assassination',
      difficulty: targetShip === 'Python' ? 'Hard' : 'Medium',
      reward: targetShip === 'Python' ? 5200 : 3400,
      reputationReward: 10,
      faction: 'GalCop Federal Authority',
      status: 'Available',
      systemId: targetLoc.dest.id,
      destinationSystemId: targetLoc.dest.id,
      destinationSystemName: targetLoc.dest.name,
      targetName: targetPirate,
      targetShipType: targetShip,
    });

    // 5. High-payout Smuggling Run (Anarchy/Feudal/Corporate)
    if (system.government === 'Anarchy' || system.government === 'Feudal' || rand.next() < 0.65) {
      const { dest: smuggleDest, distLY: smuggleDist } = this.pickNearbyDestination(system, rand, 6.5);
      const illicitName = rand.next() < 0.5 ? 'Narcotics' : 'Hand Weapons';
      const smuggleQty = rand.nextInt(2, 4);
      list.push({
        id: `smuggle-${system.id}-${smuggleDest.id}-${salt}`,
        title: `Off-Ledger Smuggling: ${illicitName} to ${smuggleDest.name}`,
        description: `Frontier Syndicate pays premium credits to slip ${smuggleQty}t of ${illicitName} past customs into ${smuggleDest.name} (${smuggleDist.toFixed(1)} LY). High payout, high legal risk.`,
        type: 'Smuggling',
        difficulty: 'Hard',
        reward: Math.round(2400 + smuggleDist * 480 + smuggleQty * 240),
        reputationReward: 12,
        faction: 'Frontier Syndicate',
        status: 'Available',
        systemId: system.id,
        destinationSystemId: smuggleDest.id,
        destinationSystemName: smuggleDest.name,
        cargoRequired: {
          name: illicitName,
          quantity: smuggleQty,
          weight: getCommodityByName(illicitName)?.weight ?? 1,
        },
      });
    }

    this.availableMissions = list;
    this.notify();
  }

  public acceptMission(mission: Mission): { success: boolean; message: string } {
    if (this.activeMission) {
      return { success: false, message: 'You already have an active mission contract.' };
    }

    // Handle cargo loading for Delivery / Smuggling / Storyline cargo missions
    if (mission.cargoRequired) {
      const ship = playerShipService.getShip();
      const totalWeight = ship.cargo.reduce((acc, c) => acc + c.quantity * c.weight, 0);
      const reqWeight = mission.cargoRequired.quantity * mission.cargoRequired.weight;

      if (totalWeight + reqWeight > ship.cargoCapacity + 0.001) {
        return {
          success: false,
          message: `Need ${reqWeight}t free cargo space to accept "${mission.title}" (free: ${Math.max(0, ship.cargoCapacity - totalWeight).toFixed(0)}t).`,
        };
      }

      const newCargo = ship.cargo.map(c => ({ ...c }));
      const existing = newCargo.find(c => c.name === mission.cargoRequired!.name);
      if (existing) {
        existing.quantity += mission.cargoRequired.quantity;
      } else {
        newCargo.push({ ...mission.cargoRequired });
      }
      playerShipService.setShip({ ...ship, cargo: newCargo });
    }

    this.activeMission = { ...mission, status: 'InProgress' };
    this.availableMissions = this.availableMissions.filter(m => m.id !== mission.id);
    this.notify();
    return { success: true, message: `Contract accepted: ${mission.title}` };
  }

  public abandonMission(system?: StarSystem): { success: boolean; message: string } {
    if (!this.activeMission) return { success: false, message: 'No active mission.' };

    const abandoned = this.activeMission;
    const ship = playerShipService.getShip();
    const faction = abandoned.faction;
    let message = 'Contract terminated.';
    let newCredits = ship.credits;
    let newCargo = [...ship.cargo];

    const fine = Math.floor(abandoned.reward * 0.1);
    const actualDeducted = Math.min(ship.credits, fine);
    if (fine > 0) {
      newCredits = Math.max(0, newCredits - fine);
      message += ` Breach penalty: ${fine.toLocaleString()} ©.`;
    }

    if (abandoned.cargoRequired) {
      const req = abandoned.cargoRequired;
      newCargo = newCargo
        .map(c => (c.name === req.name ? { ...c, quantity: Math.max(0, c.quantity - req.quantity) } : c))
        .filter(c => c.quantity > 0);
      message += ` Contract cargo (${req.name}) reclaimed.`;
    }

    playerShipService.setShip({ ...ship, credits: newCredits, cargo: newCargo });
    if (actualDeducted > 0) {
      ledgerService.record({
        systemId: system?.id ?? abandoned.systemId,
        systemName: system?.name || 'Mission Board',
        type: 'FINE',
        category: 'CONTRACTS',
        creditDelta: -actualDeducted,
        commodity: `Contract Breach: ${abandoned.title}`,
        detail: '10% contract termination penalty',
        quantity: 1,
        pricePerUnit: actualDeducted,
        totalValue: actualDeducted,
      });
    }
    commanderService.recordMissionFailed(faction);

    this.activeMission = null;
    this.notify();

    return { success: true, message };
  }

  public onNpcDestroyed(npc: NPC, currentSystemId: number) {
    if (!this.activeMission || this.activeMission.status !== 'InProgress') return;

    const m = this.activeMission;
    let updated = false;

    // Kill quota missions (Bounty or Storyline pirate_raiders)
    if (m.requiredKills && npc.type === 'Pirate' && m.systemId === currentSystemId) {
      const current = m.currentKills || 0;
      if (current < m.requiredKills) {
        const nextKills = current + 1;
        this.activeMission = { ...m, currentKills: nextKills };
        updated = true;
        if (nextKills >= m.requiredKills) {
          this.completeMissionCondition();
        }
      }
    }

    // Named target assassination or Constrictor hunt
    if (m.targetName && npc.type === 'Pirate') {
      const exactNameMatch = npc.name.toLowerCase().includes(m.targetName.toLowerCase());
      const fallbackShipMatch = m.systemId === currentSystemId && npc.shipType === m.targetShipType && Math.random() < 0.35;
      if (exactNameMatch || fallbackShipMatch) {
        this.completeMissionCondition();
        updated = true;
      }
    }

    if (updated) this.notify();
  }

  private completeMissionCondition() {
    if (this.activeMission) {
      this.activeMission = { ...this.activeMission, status: 'Completed' };
      this.notify();
    }
  }

  public checkDockingCompletion(systemId: number, systemName?: string): string | null {
    if (!this.activeMission) return null;

    const mission = this.activeMission;

    // Cargo Delivery / Smuggling / Storyline Courier Completion
    if (mission.cargoRequired && mission.status === 'InProgress' && mission.destinationSystemId === systemId) {
      const ship = playerShipService.getShip();
      const req = mission.cargoRequired;
      const hasCargo = ship.cargo.find(c => c.name === req.name && c.quantity >= req.quantity);

      if (hasCargo) {
        const newCargo = ship.cargo
          .map(c => (c.name === req.name ? { ...c, quantity: c.quantity - req.quantity } : c))
          .filter(c => c.quantity > 0);
        playerShipService.setShip({ ...ship, cargo: newCargo });

        const reward = mission.reward;
        const title = mission.title;
        this.completeMissionRewards(systemId, systemName);
        return `Contract Complete: ${title} (+${reward.toLocaleString()} ©)`;
      } else {
        commanderService.recordMissionFailed(mission.faction);
        this.activeMission = null;
        this.notify();
        return `Contract Failed: Missing required cargo (${req.quantity}t ${req.name}).`;
      }
    }

    // Completed Combat / Assassination / Storyline Claim (dock anywhere once target is down)
    if (mission.status === 'Completed') {
      const reward = mission.reward;
      const title = mission.title;
      this.completeMissionRewards(systemId, systemName);
      return `Contract Complete: ${title} (+${reward.toLocaleString()} ©)`;
    }

    return null;
  }

  private completeMissionRewards(systemId?: number, systemName?: string) {
    if (!this.activeMission) return;
    const completed = this.activeMission;
    const ship = playerShipService.getShip();
    playerShipService.setShip({ ...ship, credits: ship.credits + completed.reward });
    ledgerService.record({
      systemId: systemId ?? completed.destinationSystemId ?? completed.systemId,
      systemName: systemName || completed.destinationSystemName || 'Station',
      type: 'MISSION',
      category: 'CONTRACTS',
      creditDelta: completed.reward,
      commodity: completed.title,
      detail: completed.faction ? `Contract payout by ${completed.faction}` : 'Contract completed',
      quantity: 1,
      pricePerUnit: completed.reward,
      totalValue: completed.reward,
    });
    commanderService.recordMissionCompleted(
      completed.faction,
      completed.reputationReward ?? 8,
      completed.storylineId
    );
    this.activeMission = null;
    this.lastSystemKey = ''; // Regenerate board with next storyline step if available
    this.notify();
  }
}

export const missionService = new MissionService();
