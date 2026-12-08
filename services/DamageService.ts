import { Ship, NPC, Projectile } from '../types';
import { effectsService } from './effectsService';
import { audioService } from './audioService';
import { playerShipService } from './playerShipService';
import { aiService } from './aiService';
import { salvageService } from './SalvageService';
import { missionService } from './missionService';
import { commanderService } from './commanderService';
import { getShipEquipmentCapabilities } from './stationService';

export interface DamageResult {
  targetId: string;
  destroyed: boolean;
  damage: number;
  isPlayer: boolean;
}

class DamageService {
  private destructionSubscribers: ((result: DamageResult) => void)[] = [];
  private currentSystemId: number = 0;

  public setCurrentSystemId(id: number) {
    this.currentSystemId = id;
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

  public processCollision(projectile: Projectile, target: Ship | NPC): DamageResult {
    const isPlayer = !('aiState' in target);
    const playerShip = playerShipService.getShip();
    let actualTarget: Ship | NPC = target;

    if (!isPlayer) {
      const freshNpc = aiService.getNpcs().find(n => n.id === target.id);
      if (freshNpc) {
        actualTarget = freshNpc;
      }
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

    // E.C.M. countermeasure cuts incoming missile damage in half for player
    let damage = projectile.damage;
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

      if (hitByPlayer) {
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
        isHostile: hitByPlayer ? true : npc.isHostile,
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
        const destroyedNpc = actualTarget as NPC;
        const salvagePool = ['Minerals', 'Machine Parts', 'Alloys', 'Luxury Goods'];
        const droppedGood =
          destroyedNpc.type === 'Pirate'
            ? salvagePool[Math.floor(Math.random() * salvagePool.length)]
            : 'Food Rations';

        salvageService.spawnSalvage(destroyedNpc.position, {
          name: droppedGood,
          quantity: Math.ceil(Math.random() * 3),
          weight: 1,
        });

        aiService.removeNpc(destroyedNpc.id);

        if (hitByPlayer) {
          const isSpecial =
            destroyedNpc.name?.toLowerCase().includes('constrictor') ||
            (destroyedNpc.bounty ?? 0) >= 1500;
          commanderService.recordKill(destroyedNpc.type, destroyedNpc.bounty || 350, isSpecial);
        }

        missionService.onNpcDestroyed(destroyedNpc, this.currentSystemId);
      }

      result.destroyed = true;
      this.notifyDestruction(result);
    }

    return result;
  }
}

export const damageService = new DamageService();