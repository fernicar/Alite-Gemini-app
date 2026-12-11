import { Ship, NPC, Projectile } from '../types';
import { effectsService } from './effectsService';
import { audioService } from './audioService';
import { playerShipService } from './playerShipService';
import { aiService } from './aiService';
import { salvageService } from './SalvageService';
import { missionService } from './missionService';
import { commanderService } from './commanderService';
import { getShipEquipmentCapabilities } from './stationService';
import { getCommodityByName } from '../data/commodities';

export interface DamageResult {
  targetId: string;
  destroyed: boolean;
  damage: number;
  isPlayer: boolean;
}

class DamageService {
  private destructionSubscribers: ((result: DamageResult) => void)[] = [];
  private currentSystemId: number = 0;
  private currentSystemName: string = 'Deep Space';

  public setCurrentSystemId(id: number, name?: string) {
    this.currentSystemId = id;
    if (name) this.currentSystemName = name;
  }

  public onTargetDestroyed(callback: (result: DamageResult) => void): () => void {
    this.destructionSubscribers.push(callback);
    return () => {
      this.destructionSubscribers = this.destructionSubscribers.filter(cb => cb !== callback);
    };
  }

  private notifyDestruction(result: DamageResult) {
    this.destructionSubscribers.forEach(cb => cb(result));
  }

  private handleNpcDestruction(destroyedNpc: NPC, hitByPlayer: boolean, minedByMiningLaser: boolean) {
    if (destroyedNpc.type === 'Asteroid') {
      // Asteroids fragment into scoopable minerals; Mining Lasers yield rich canisters per Alite lore
      const orePool = minedByMiningLaser
        ? ['Minerals', 'Alloys', 'Gold', 'Platinum', 'Precious Metals', 'Radioactives']
        : ['Minerals', 'Ore'];
      const canisterCount = minedByMiningLaser ? 2 : 1;
      for (let i = 0; i < canisterCount; i++) {
        const ore = orePool[Math.floor(Math.random() * orePool.length)];
        const commodity = getCommodityByName(ore);
        salvageService.spawnSalvage(
          {
            x: destroyedNpc.position.x + (Math.random() - 0.5) * 45,
            y: destroyedNpc.position.y + (Math.random() - 0.5) * 25,
            z: destroyedNpc.position.z + (Math.random() - 0.5) * 45,
          },
          {
            name: ore,
            quantity: minedByMiningLaser ? Math.ceil(Math.random() * 2) + 1 : 1,
            weight: commodity?.weight ?? 1,
          }
        );
      }
      aiService.removeNpc(destroyedNpc.id);
      return;
    }

    const salvagePool = ['Minerals', 'Machine Parts', 'Alloys', 'Luxury Goods', 'Gold', 'Furs', 'Alien Items'];
    const droppedGood =
      destroyedNpc.type === 'Pirate'
        ? salvagePool[Math.floor(Math.random() * salvagePool.length)]
        : 'Food Rations';
    const commodity = getCommodityByName(droppedGood);

    salvageService.spawnSalvage(destroyedNpc.position, {
      name: droppedGood,
      quantity: Math.ceil(Math.random() * 3),
      weight: commodity?.weight ?? 1,
    });

    aiService.removeNpc(destroyedNpc.id);

    if (hitByPlayer) {
      const isSpecial =
        destroyedNpc.name?.toLowerCase().includes('constrictor') ||
        (destroyedNpc.bounty ?? 0) >= 1500;
      commanderService.recordKill(destroyedNpc.type, destroyedNpc.bounty || 350, isSpecial, {
        systemId: this.currentSystemId,
        systemName: this.currentSystemName,
        targetName: destroyedNpc.name,
        shipType: destroyedNpc.shipType,
      });
    }

    missionService.onNpcDestroyed(destroyedNpc, this.currentSystemId);
  }

  /**
   * Canonical Alite Medusa Pandora Energy Bomb blast: obliterates nearby ships,
   * asteroids, and missiles within blast radius.
   */
  public applyEnergyBombBlast(
    origin: { x: number; y: number; z: number },
    radius: number = 4500
  ): { shipsDestroyed: number; asteroidsDestroyed: number } {
    const npcs = [...aiService.getNpcs()];
    let shipsDestroyed = 0;
    let asteroidsDestroyed = 0;

    const radiusSq = radius * radius;
    for (const npc of npcs) {
      const dx = npc.position.x - origin.x;
      const dy = npc.position.y - origin.y;
      const dz = npc.position.z - origin.z;
      if (dx * dx + dy * dy + dz * dz > radiusSq) continue;

      // In Alite, Energy Bomb destroys hostiles and asteroids in vicinity (sparing peaceful friendlies unless already hostile)
      if (!npc.isHostile && npc.type !== 'Asteroid') continue;

      effectsService.createExplosion(npc.position, 'large');
      this.handleNpcDestruction(npc, true, false);
      if (npc.type === 'Asteroid') asteroidsDestroyed += 1;
      else shipsDestroyed += 1;

      this.notifyDestruction({
        targetId: npc.id,
        destroyed: true,
        damage: 999,
        isPlayer: false,
      });
    }

    return { shipsDestroyed, asteroidsDestroyed };
  }

  public processCollision(projectile: Projectile, target: Ship | NPC): DamageResult {
    const isPlayer = !('aiState' in target);
    const playerShip = playerShipService.getShip();
    let actualTarget: Ship | NPC = target;

    if (!isPlayer) {
      const freshNpc = aiService.getNpcs().find(n => n.id === target.id);
      if (!freshNpc) {
        return { targetId: target.id, destroyed: false, damage: 0, isPlayer: false };
      }
      actualTarget = freshNpc;
    } else {
      actualTarget = playerShip;
    }

    let currentHull = actualTarget.hull;
    let currentShields = actualTarget.shields;

    // Compute subtle stereo pan and distance attenuation relative to player ship
    const dx = actualTarget.position.x - playerShip.position.x;
    const dz = actualTarget.position.z - playerShip.position.z;
    const dist = Math.hypot(dx, dz);
    const spatial = isPlayer
      ? undefined
      : {
          pan: Math.max(-0.85, Math.min(0.85, dx / 700)),
          gain: Math.max(0.22, Math.min(1, 1 - dist / 1800)),
        };

    if (currentShields > 0) {
      effectsService.createShieldImpact(actualTarget.position, 0);
      audioService.playShieldImpactSound(isPlayer, spatial);
    } else {
      effectsService.createHullImpact(actualTarget.position);
      audioService.playHullImpactSound(isPlayer, spatial);
    }

    let damage = projectile.damage;

    // Mining laser deals 3x fragmentation damage against Asteroids
    if (!isPlayer && (actualTarget as NPC).type === 'Asteroid' && projectile.isMining) {
      damage = Math.round(damage * 3);
    }

    // Passive E.C.M. countermeasure mitigation if an incoming missile impacts player
    if (isPlayer && projectile.type === 'missile') {
      const caps = getShipEquipmentCapabilities(playerShip);
      if (caps.ecmCapable) {
        damage = Math.round(damage * 0.5);
        audioService.playEcmPulseSound();
      }
    }

    if (currentShields > 0) {
      const shieldDamage = Math.min(currentShields, damage);
      currentShields -= shieldDamage;
      const spillover = damage - shieldDamage;
      if (spillover > 0) currentHull -= spillover;
    } else {
      currentHull -= damage;
    }

    const hitByPlayer = projectile.ownerId === playerShip.id;

    if (isPlayer) {
      playerShipService.applyDamage(damage);
      const updatedShip = playerShipService.getShip();
      currentHull = updatedShip.hull;
      if (currentHull > 0 && currentHull / updatedShip.maxHull < 0.3) {
        audioService.playWarningAlertSound();
      }
    } else {
      const npc = actualTarget as NPC;
      let newAiState = npc.aiState;
      let newTargetId = npc.targetId;

      if (hitByPlayer && npc.type !== 'Asteroid') {
        // Assault citation if player attacks non-hostile Trader or Police
        if (!npc.isHostile && (npc.type === 'Trader' || npc.type === 'Police')) {
          commanderService.addOffense(
            npc.type === 'Police' ? 400 : 150,
            `Unprovoked weapons fire on ${npc.type} vessel`
          );
        }

        if (npc.type === 'Pirate' || npc.type === 'Police') {
          newAiState = 'DOGFIGHT';
          newTargetId = projectile.ownerId;
        } else if (npc.type === 'Trader') {
          newAiState = 'FLEEING';
          newTargetId = projectile.ownerId;
        }
      }

      const updatedNpc: NPC = {
        ...npc,
        hull: currentHull,
        shields: currentShields,
        isHostile: npc.type === 'Asteroid' ? false : hitByPlayer ? true : npc.isHostile,
        aiState: newAiState,
        targetId: newTargetId,
      };

      aiService.updateNpc(updatedNpc);
    }

    const result: DamageResult = { targetId: actualTarget.id, destroyed: false, damage, isPlayer };

    if (currentHull <= 0) {
      effectsService.createExplosion(actualTarget.position, 'large');
      audioService.playExplosionSound('large', spatial);

      if (!isPlayer) {
        this.handleNpcDestruction(
          actualTarget as NPC,
          hitByPlayer,
          Boolean(projectile.isMining)
        );
      }

      result.destroyed = true;
      this.notifyDestruction(result);
    }

    return result;
  }
}

export const damageService = new DamageService();