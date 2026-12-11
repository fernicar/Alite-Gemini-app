import { Ship } from '../types';
import { createInitialShip, normalizeShipEquipment } from './shipService';
import { physicsService3D } from './physicsService3D';
import { getShipEquipmentCapabilities } from './stationService';

class PlayerShipService {
    private ship: Ship;
    private cloaked: boolean = false;
    private subscribers: (() => void)[] = [];

    constructor() {
        const initialShip = createInitialShip();
        this.ship = {
            ...initialShip,
            legalStatus: 'Clean'
        };
        this.setShip(this.ship);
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

    public getShip(): Ship {
        return this.ship;
    }

    public isCloaked(): boolean {
        return this.cloaked;
    }

    public setCloaked(active: boolean) {
        const caps = getShipEquipmentCapabilities(this.ship);
        const next = active && caps.cloakingDevice && this.ship.energy > 0.5;
        if (this.cloaked !== next) {
            this.cloaked = next;
            this.notify();
        }
    }

    public toggleCloak(): boolean {
        const caps = getShipEquipmentCapabilities(this.ship);
        if (!caps.cloakingDevice) {
            this.cloaked = false;
            return false;
        }
        if (this.cloaked) {
            this.cloaked = false;
            this.notify();
            return false;
        }
        if (this.ship.energy <= 1.0) {
            return false;
        }
        this.cloaked = true;
        this.notify();
        return true;
    }

    public setShip(newShip: Ship) {
        const normalized = normalizeShipEquipment(newShip);

        if (this.ship && this.ship.id && this.ship.id !== normalized.id) {
            const oldBody = physicsService3D.getShipBody();
            if (oldBody) {
                physicsService3D.removeBody(oldBody);
            }
        }

        if (!physicsService3D.getShipBody() && normalized.id) {
            physicsService3D.initializeShip(normalized);
        }

        this.ship = normalized;

        // Disengage cloak if Cloaking Device was uninstalled
        if (this.cloaked && !getShipEquipmentCapabilities(this.ship).cloakingDevice) {
            this.cloaked = false;
        }

        this.updatePhysicsFromPips();
        this.notify();
    }

    public reset() {
        const initialShip = createInitialShip();
        const freshShip = {
            ...initialShip,
            legalStatus: 'Clean' as const
        };

        const oldBody = physicsService3D.getShipBody();
        if (oldBody) {
            physicsService3D.removeBody(oldBody);
            physicsService3D.shipBody = null;
        }

        this.cloaked = false;
        this.ship = freshShip;
        physicsService3D.initializeShip(this.ship);
        this.updatePhysicsFromPips();
        this.notify();
    }

    private updatePhysicsFromPips() {
        if (!this.ship) return;
        const { eng } = this.ship.energyPips;
        // Pips effect: 0 pips = 75%, 2 pips = 100%, 4 pips = 125%
        const multiplier = 0.75 + (eng / 4) * 0.5;
        physicsService3D.updateShipPerformance({ topSpeedMultiplier: multiplier, turnRateMultiplier: multiplier });
    }

    public setEnergyPips(pips: { sys: number; eng: number; wep: number }) {
        if (this.ship.energyPips.sys !== pips.sys || this.ship.energyPips.eng !== pips.eng || this.ship.energyPips.wep !== pips.wep) {
            this.ship.energyPips = pips;
            this.updatePhysicsFromPips();
            this.notify();
        }
    }

    public handlePlayerInput(_pressedKeys: Set<string>) {
        // Handled by playerController3D
    }

    /**
     * Fires one missile from an armed MissilePylon slot and keeps ship.missiles in sync.
     */
    public fireMissile(): { fired: boolean; damage: number } {
        const loadedIdx = this.ship.slots.findIndex(
            s => s.type === 'MissilePylon' && s.equippedItem !== null
        );
        if (loadedIdx !== -1) {
            const damage = this.ship.slots[loadedIdx].equippedItem?.stats.missileDamage ?? 55;
            const updatedSlots = this.ship.slots.map((s, idx) =>
                idx === loadedIdx ? { ...s, equippedItem: null, chargesRemaining: undefined } : s
            );
            const remaining = updatedSlots.filter(
                s => s.type === 'MissilePylon' && s.equippedItem !== null
            ).length;
            this.ship = {
                ...this.ship,
                slots: updatedSlots,
                missiles: remaining,
            };
            this.notify();
            return { fired: true, damage };
        }

        if (this.ship.missiles > 0) {
            this.ship = {
                ...this.ship,
                missiles: this.ship.missiles - 1,
            };
            this.notify();
            return { fired: true, damage: 55 };
        }
        return { fired: false, damage: 0 };
    }

    public applyDamage(amount: number): { type: 'shield' | 'hull'; newHull: number; newShields: number } {
        let newShields = this.ship.shields;
        let newHull = this.ship.hull;
        let damageType: 'shield' | 'hull' = 'hull';

        if (newShields > 0) {
            damageType = 'shield';
            const tempShields = newShields - amount;
            if (tempShields < 0) {
                newHull += tempShields;
                newShields = 0;
            } else {
                newShields = tempShields;
            }
        } else {
            damageType = 'hull';
            newHull -= amount;
        }

        this.ship = {
            ...this.ship,
            shields: Math.max(0, newShields),
            hull: Math.max(0, newHull),
        };
        this.notify();

        return { type: damageType, newHull: this.ship.hull, newShields: this.ship.shields };
    }

    public rechargeSystems(deltaTime: number) {
        const { sys, wep } = this.ship.energyPips;
        const caps = getShipEquipmentCapabilities(this.ship);
        const rechargeBoost = caps.energyRechargeMultiplier; // 1.0x base, 1.8x Extra Energy Unit, 2.6x Naval Energy Unit

        let { shields, energy } = this.ship;
        let changed = false;

        // Active Cloaking Device drains ship energy continuously
        if (this.cloaked) {
            const cloakDrain = 1.85 * deltaTime;
            energy = Math.max(0, energy - cloakDrain);
            changed = true;
            if (energy <= 0.05) {
                this.cloaked = false;
            }
        }

        const baseShieldRecharge = (this.ship.maxShields / 60) * rechargeBoost;
        const baseEnergyRecharge = (this.ship.maxEnergy / 15) * rechargeBoost;

        const shieldRechargeRate = (sys / 2) * baseShieldRecharge;
        // Reduced weapon capacitor recharge while cloak is actively drawing reactor output
        const energyRechargeRate = (wep / 2) * baseEnergyRecharge * (this.cloaked ? 0.35 : 1.0);

        const newShields = Math.max(0, Math.min(this.ship.maxShields, shields + shieldRechargeRate * deltaTime));
        const newEnergy = Math.max(0, Math.min(this.ship.maxEnergy, energy + energyRechargeRate * deltaTime));

        if (newShields !== this.ship.shields || newEnergy !== this.ship.energy || changed) {
            this.ship = {
                ...this.ship,
                shields: newShields,
                energy: newEnergy,
            };
            this.notify();
        }
    }

    public useEnergy(amount: number) {
        this.ship = {
            ...this.ship,
            energy: Math.max(0, Math.min(this.ship.maxEnergy, this.ship.energy - amount))
        };
        this.notify();
    }
}

export const playerShipService = new PlayerShipService();
