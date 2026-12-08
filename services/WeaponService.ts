
import { Ship } from '../types';
import { playerShipService } from './playerShipService';
import { physicsService3D } from './physicsService3D';
import { audioService } from './audioService';
import * as THREE from 'three';

class WeaponService {
    private cooldowns = new Map<string, number>(); // slotIndex -> cooldown remaining

    public reset() {
        this.cooldowns.clear();
    }

    public update(deltaTime: number) {
        this.cooldowns.forEach((time, key) => {
            if (time > 0) {
                this.cooldowns.set(key, Math.max(0, time - deltaTime));
            }
        });
    }

    public firePlayerWeapons(direction?: THREE.Vector3) {
        const ship = playerShipService.getShip();
        
        // Filter for equipped weapons
        const weaponSlots = ship.slots.map((slot, index) => ({ slot, index }))
            .filter(({ slot }) => slot.type === 'Hardpoint' && slot.equippedItem?.category === 'Weapon');

        if (weaponSlots.length === 0) return;

        // Calculate total energy needed
        const totalEnergyCost = weaponSlots.reduce((acc, { slot }) => acc + (slot.equippedItem?.powerDraw || 0), 0);
        
        if (ship.energy < totalEnergyCost) {
            audioService.playWeaponEmptySound();
            return;
        }

        let fired = false;
        let primaryWeaponName = '';

        weaponSlots.forEach(({ slot, index }) => {
            const cooldownKey = `player-${index}`;
            if ((this.cooldowns.get(cooldownKey) || 0) <= 0) {
                const damage = slot.equippedItem?.stats?.damage || 0;
                const speed = 1250;

                physicsService3D.fireProjectile(ship.id, damage, speed, 'laser', undefined, direction);

                const rate = slot.equippedItem?.stats?.rate || 2;
                const delay = rate > 0 ? 1 / rate : 0.5;

                this.cooldowns.set(cooldownKey, delay);
                if (!primaryWeaponName && slot.equippedItem?.name) {
                    primaryWeaponName = slot.equippedItem.name.toLowerCase();
                }
                fired = true;
            }
        });

        if (fired) {
            playerShipService.useEnergy(totalEnergyCost);
            const variant = primaryWeaponName.includes('military')
                ? 'military'
                : primaryWeaponName.includes('beam')
                ? 'beam'
                : 'pulse';
            audioService.playLaserSound(variant);
        }
    }
}

export const weaponService = new WeaponService();
