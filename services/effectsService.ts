import { VisualEffect } from '../types';

class EffectsService {
    private effects: VisualEffect[] = [];
    private subscribers: (() => void)[] = [];
    private effectCounter = 0;

    public subscribe(callback: () => void): () => void {
        this.subscribers.push(callback);
        return () => {
            this.subscribers = this.subscribers.filter(cb => cb !== callback);
        };
    }

    private notify() {
        this.subscribers.forEach(cb => cb());
    }

    public getEffects(): VisualEffect[] {
        return this.effects;
    }

    public clearEffects() {
        this.effects = [];
        this.notify();
    }

    public createExplosion(position: { x: number; y: number; z?: number }, size: 'small' | 'large') {
        const id = `effect-${this.effectCounter++}`;
        const maxLife = size === 'large' ? 1000 : 350;
        const maxSize = size === 'large' ? 110 : 28;

        const newEffect: VisualEffect = {
            id,
            type: 'explosion',
            position: { x: position.x, y: position.y, z: position.z || 0 },
            size: 4,
            maxSize,
            remainingLife: maxLife,
            maxLife,
        };
        this.effects.push(newEffect);
        this.notify();
    }

    public createShieldImpact(position: { x: number; y: number; z?: number }, angle: number) {
        const id = `effect-${this.effectCounter++}`;
        const maxLife = 300;
        const newEffect: VisualEffect = {
            id,
            type: 'shield_impact',
            position: { x: position.x, y: position.y, z: position.z || 0 },
            size: 16,
            maxSize: 40,
            remainingLife: maxLife,
            maxLife,
            angle,
        };
        this.effects.push(newEffect);
        this.notify();
    }

    public createHullImpact(position: { x: number; y: number; z?: number }) {
        const id = `effect-${this.effectCounter++}`;
        const maxLife = 220;
        const newEffect: VisualEffect = {
            id,
            type: 'hull_impact',
            position: { x: position.x, y: position.y, z: position.z || 0 },
            size: 4,
            maxSize: 22,
            remainingLife: maxLife,
            maxLife,
        };
        this.effects.push(newEffect);
        this.notify();
    }

    public createEnergyBombWave(position: { x: number; y: number; z?: number }) {
        const id = `effect-${this.effectCounter++}`;
        const maxLife = 1200;
        const newEffect: VisualEffect = {
            id,
            type: 'energy_bomb',
            position: { x: position.x, y: position.y, z: position.z || 0 },
            size: 20,
            maxSize: 1800,
            remainingLife: maxLife,
            maxLife,
        };
        this.effects.push(newEffect);
        this.notify();
    }

    public createEcmPulseWave(position: { x: number; y: number; z?: number }) {
        const id = `effect-${this.effectCounter++}`;
        const maxLife = 750;
        const newEffect: VisualEffect = {
            id,
            type: 'ecm_pulse',
            position: { x: position.x, y: position.y, z: position.z || 0 },
            size: 15,
            maxSize: 950,
            remainingLife: maxLife,
            maxLife,
        };
        this.effects.push(newEffect);
        this.notify();
    }

    public update(deltaTime: number) {
        if (this.effects.length === 0) return;

        const dtMs = deltaTime * 1000;
        this.effects.forEach(effect => {
            effect.remainingLife -= dtMs;
            const lifeProgress = Math.max(0, Math.min(1, 1 - effect.remainingLife / effect.maxLife));
            effect.size = Math.max(2, effect.maxSize * lifeProgress);
        });

        this.effects = this.effects.filter(effect => effect.remainingLife > 0);
        this.notify();
    }
}

export const effectsService = new EffectsService();