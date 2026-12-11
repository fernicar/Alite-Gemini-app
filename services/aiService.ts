import { NPC, StarSystem, Ship } from '../types';
import { SHIPS_FOR_SALE } from '../data/ships';
import { physicsService3D } from './physicsService3D';
import { playerShipService } from './playerShipService';
import { missionService } from './missionService';
import { settingsService } from './settingsService';
import { audioService } from './audioService';
import { effectsService } from './effectsService';
import * as CANNON from 'cannon-es';

const PIRATE_SHIP_TYPES = ['Viper', 'Adder', 'Cobra Mk III'];
const PIRATE_CALLSIGNS = ['Red Corsair', 'Void Fang', 'Iron Jackal', 'Rift Marauder', 'Black Talon', 'Star Viper'];

class AIService {
    private npcs: NPC[] = [];
    private systemCleared: boolean = false;
    private subscribers: (() => void)[] = [];
    private cooldowns = new Map<string, number>(); // npcId -> laser firing cooldown
    private missileCooldowns = new Map<string, number>(); // npcId -> missile firing cooldown
    private npcEcmCooldowns = new Map<string, number>(); // npcId -> NPC ECM cooldown

    public subscribe(callback: () => void): () => void {
        this.subscribers.push(callback);
        return () => {
            this.subscribers = this.subscribers.filter(cb => cb !== callback);
        };
    }

    private notify() {
        this.subscribers.forEach(cb => cb());
    }

    public getNpcs(): NPC[] {
        return this.npcs;
    }

    public getNpcCount(): number {
        return this.npcs.length;
    }

    public isSystemCleared(): boolean {
        return this.systemCleared;
    }

    public clearNpcs() {
        this.npcs = [];
        this.cooldowns.clear();
        this.missileCooldowns.clear();
        this.npcEcmCooldowns.clear();
        this.systemCleared = false;
        this.notify();
    }

    public updateNpc(updatedNpc: NPC) {
        const index = this.npcs.findIndex(n => n.id === updatedNpc.id);
        if (index !== -1) {
            this.npcs[index] = updatedNpc;
            this.notify();
        }
    }

    public removeNpc(npcId: string) {
        this.npcs = this.npcs.filter(n => n.id !== npcId);
        physicsService3D.removeNpcBody(npcId);

        if (this.npcs.every(n => !n.isHostile)) {
            this.systemCleared = true;
        }
        this.notify();
    }

    public createNpcShip(
        shipType: string,
        npcType: 'Pirate' | 'Trader' | 'Police' | 'Asteroid',
        spawnPos?: { x: number; y: number; z: number },
        customName?: string,
        customBounty?: number
    ): NPC | null {
        const id = `${npcType.toLowerCase()}-${Date.now()}-${Math.random()}`;
        const position = spawnPos || {
            x: (Math.random() - 0.5) * 8000,
            y: 0,
            z: (Math.random() - 0.5) * 8000,
        };

        if (npcType === 'Asteroid') {
            return {
                id,
                name: customName || `Mineral Asteroid #${Math.floor(100 + Math.random() * 900)}`,
                type: 'Asteroid',
                shipType: 'Asteroid',
                hull: 45,
                maxHull: 45,
                shields: 0,
                maxShields: 0,
                position,
                isHostile: false,
                aiState: 'IDLE',
                velocity: { x: 0, y: 0, z: 0 },
                angle: 0,
                bounty: 0,
                missiles: 0,
                hasEcm: false,
            };
        }

        const shipSpecData = SHIPS_FOR_SALE.find(s => s.type === shipType);
        if (!shipSpecData) {
            console.error(`Could not find ship spec for '${shipType}'`);
            return null;
        }
        const spec = shipSpecData.spec;

        const defaultBounty =
            npcType === 'Pirate'
                ? shipType === 'Python'
                    ? 950
                    : shipType === 'Cobra Mk III'
                    ? 550
                    : shipType === 'Viper'
                    ? 450
                    : 300
                : 0;

        const defaultName =
            npcType === 'Pirate'
                ? `${this.randomChoice(PIRATE_CALLSIGNS)} (${shipType})`
                : npcType === 'Police'
                ? `GalCop Viper Patrol`
                : `Free Trader (${shipType})`;

        // Pirates on Cobra/Python carry 1-2 homing missiles; Traders & Police sometimes carry ECM per Alite lore
        const npcMissiles =
            npcType === 'Pirate'
                ? shipType === 'Cobra Mk III' || shipType === 'Python'
                    ? 2
                    : Math.random() < 0.45
                    ? 1
                    : 0
                : npcType === 'Police'
                ? 1
                : 0;

        const hasEcm =
            npcType === 'Trader'
                ? Math.random() < 0.45
                : npcType === 'Police'
                ? Math.random() < 0.5
                : false;

        return {
            id,
            name: customName || defaultName,
            type: npcType,
            shipType,
            hull: spec.hull,
            maxHull: spec.hull,
            shields: spec.shields,
            maxShields: spec.shields,
            position,
            isHostile: npcType === 'Pirate',
            aiState: npcType === 'Trader' ? 'TRAVEL_TO_STATION' : 'PATROLLING',
            velocity: { x: 0, y: 0, z: 0 },
            angle: 0,
            bounty: customBounty ?? defaultBounty,
            missiles: npcMissiles,
            hasEcm,
        };
    }

    private randomInt(min: number, max: number): number {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    private randomChoice<T>(arr: readonly T[]): T {
        return arr[Math.floor(Math.random() * arr.length)];
    }

    public spawnEntities(currentSystem: StarSystem) {
        this.clearNpcs();

        const stationPos = { x: 0, y: 0, z: -3400 };
        const jumpPoint = { x: 0, y: 0, z: 0 };

        const difficulty = settingsService.getSettings().difficulty;
        const extraPirates = difficulty === 'Ironman' ? 2 : difficulty === 'Veteran' ? 1 : 0;

        const isAnarchy = currentSystem.government === 'Anarchy';
        const activeMission = missionService.getActiveMission();
        const needsPirateKillsHere =
            activeMission &&
            activeMission.status === 'InProgress' &&
            activeMission.systemId === currentSystem.id &&
            !!activeMission.requiredKills;

        const minPirates = needsPirateKillsHere ? 3 : isAnarchy ? 2 : 0;
        const maxPirates = (isAnarchy ? 5 : 2) + extraPirates + (needsPirateKillsHere ? 2 : 0);
        const numPirates = this.randomInt(minPirates, maxPirates);
        const numTraders = this.randomInt(2, 4);
        const numPolice =
            currentSystem.government !== 'Anarchy' && currentSystem.government !== 'Feudal'
                ? this.randomInt(2, 4)
                : 0;
        const numAsteroids = currentSystem.economy === 'Mining' ? this.randomInt(5, 7) : this.randomInt(2, 4);

        const newNpcs: NPC[] = [];

        // Spawn Traders along the lane from jump point toward station in 3D space
        for (let i = 0; i < numTraders; i++) {
            const spawnPos = {
                x: jumpPoint.x + (Math.random() - 0.5) * 900,
                y: (Math.random() - 0.5) * 240,
                z: jumpPoint.z - 250 - Math.random() * 900,
            };
            const npc = this.createNpcShip('Cobra Mk III', 'Trader', spawnPos);
            if (npc) {
                npc.navigationTarget = stationPos;
                newNpcs.push(npc);
            }
        }

        // Spawn Police orbiting near station in 3D
        for (let i = 0; i < numPolice; i++) {
            const angle = (i / Math.max(1, numPolice)) * Math.PI * 2 + Math.random() * 0.5;
            const orbitRadius = 380 + Math.random() * 220;
            const spawnPos = {
                x: stationPos.x + Math.cos(angle) * orbitRadius,
                y: stationPos.y + (Math.random() - 0.5) * 220,
                z: stationPos.z + Math.sin(angle) * orbitRadius,
            };
            const npc = this.createNpcShip('Viper', 'Police', spawnPos);
            if (npc) {
                npc.isHostile = false;
                npc.navigationTarget = stationPos;
                newNpcs.push(npc);
            }
        }

        // Spawn Pirates along the space lane between jump point and station (3D ambush)
        for (let i = 0; i < numPirates; i++) {
            const lerpFactor = 0.28 + Math.random() * 0.44;
            const ambushPos = {
                x: jumpPoint.x + (stationPos.x - jumpPoint.x) * lerpFactor + (Math.random() - 0.5) * 1200,
                y: (Math.random() - 0.5) * 380,
                z: jumpPoint.z + (stationPos.z - jumpPoint.z) * lerpFactor + (Math.random() - 0.5) * 500,
            };

            const randomShipType = this.randomChoice(PIRATE_SHIP_TYPES);
            const npc = this.createNpcShip(randomShipType, 'Pirate', ambushPos);
            if (npc) newNpcs.push(npc);
        }

        // Spawn Mineable Asteroids drifting near the orbital belt (for Mining Laser + Fuel Scoop)
        for (let i = 0; i < numAsteroids; i++) {
            const side = i % 2 === 0 ? 1 : -1;
            const astPos = {
                x: side * (550 + Math.random() * 1100),
                y: (Math.random() - 0.5) * 420,
                z: -900 - Math.random() * 2100,
            };
            const ast = this.createNpcShip('Asteroid', 'Asteroid', astPos);
            if (ast) newNpcs.push(ast);
        }

        // Spawn Named Assassination / Storyline Target (e.g., The Constrictor) if active in this system
        if (
            activeMission &&
            activeMission.status === 'InProgress' &&
            activeMission.targetName &&
            activeMission.systemId === currentSystem.id
        ) {
            const targetPos = {
                x: (Math.random() - 0.5) * 650,
                y: (Math.random() - 0.5) * 260,
                z: stationPos.z * 0.5 + (Math.random() - 0.5) * 500,
            };
            const isConstrictor = activeMission.storylineId === 'constrictor_hunt';
            const bossNpc = this.createNpcShip(
                activeMission.targetShipType || 'Viper',
                'Pirate',
                targetPos,
                activeMission.targetName,
                isConstrictor ? 3000 : 1600
            );
            if (bossNpc) {
                if (isConstrictor) {
                    bossNpc.shipType = 'Constrictor';
                    bossNpc.maxHull = Math.round(bossNpc.maxHull * 1.35);
                    bossNpc.hull = bossNpc.maxHull;
                    bossNpc.maxShields = Math.round(bossNpc.maxShields * 1.4);
                    bossNpc.shields = bossNpc.maxShields;
                    bossNpc.missiles = 3;
                    bossNpc.hasEcm = true;
                }
                newNpcs.push(bossNpc);
            }
        }

        this.npcs = newNpcs;
        this.systemCleared = this.npcs.every(n => !n.isHostile);

        // Initial sync with physics engine
        this.npcs.forEach(npc => {
            physicsService3D.initializeNpc(npc);
            if (npc.type === 'Asteroid') {
                const body = physicsService3D.getNpcBody(npc.id);
                if (body) {
                    body.angularVelocity.set(
                        (Math.random() - 0.5) * 0.45,
                        (Math.random() - 0.5) * 0.45,
                        (Math.random() - 0.5) * 0.35
                    );
                }
            }
        });

        this.notify();
    }

    public update(deltaTime: number) {
        const playerShip = playerShipService.getShip();
        const playerBody = physicsService3D.getShipBody();
        const playerCloaked = playerShipService.isCloaked();
        const activeProjectiles = physicsService3D.getProjectiles();

        this.npcs.forEach(npc => {
            const npcBody = physicsService3D.getNpcBody(npc.id);
            if (!npcBody) return;

            if (npc.type === 'Asteroid') {
                // Gentle tumble in place
                npcBody.velocity.scale(0.95, npcBody.velocity);
                npc.position.x = npcBody.position.x;
                npc.position.y = npcBody.position.y;
                npc.position.z = npcBody.position.z;
                return;
            }

            // NPC ECM defense against incoming un-jammed player missiles
            const ecmCd = this.npcEcmCooldowns.get(npc.id) || 0;
            if (ecmCd > 0) {
                this.npcEcmCooldowns.set(npc.id, Math.max(0, ecmCd - deltaTime));
            } else if (npc.hasEcm) {
                const threatMissile = activeProjectiles.find(
                    p =>
                        p.type === 'missile' &&
                        p.targetId === npc.id &&
                        !p.ecmResistant &&
                        Math.hypot(
                            p.position.x - npcBody.position.x,
                            p.position.y - npcBody.position.y,
                            p.position.z - npcBody.position.z
                        ) < 420
                );
                if (threatMissile && Math.random() < 0.04) {
                    const { destroyedPositions } = physicsService3D.destroyMissilesInRadius(
                        npcBody.position,
                        500,
                        true
                    );
                    if (destroyedPositions.length > 0) {
                        destroyedPositions.forEach(pos => effectsService.createExplosion(pos, 'small'));
                        effectsService.createEcmPulseWave(npcBody.position);
                        audioService.playEcmPulseSound();
                        this.npcEcmCooldowns.set(npc.id, 6.0);
                    }
                }
            }

            // 1. Update State Decision
            this.updateNPCState(npc, playerShip, playerBody, npcBody, playerCloaked);

            // 2. Execute Action based on State
            this.executeNPCAction(npc, npcBody, playerShip, playerBody, playerCloaked);

            // Sync physics position back to data model
            npc.position.x = npcBody.position.x;
            npc.position.y = npcBody.position.y;
            npc.position.z = npcBody.position.z;

            // Handle weapon cooldowns
            const currentCooldown = this.cooldowns.get(npc.id) || 0;
            if (currentCooldown > 0) {
                this.cooldowns.set(npc.id, Math.max(0, currentCooldown - deltaTime));
            }
            const mCd = this.missileCooldowns.get(npc.id) || 0;
            if (mCd > 0) {
                this.missileCooldowns.set(npc.id, Math.max(0, mCd - deltaTime));
            }
        });
    }

    private updateNPCState(
        npc: NPC,
        playerShip: Ship,
        playerBody: CANNON.Body | null,
        npcBody: CANNON.Body,
        playerCloaked: boolean
    ) {
        // Global: Flee if low health
        if (npc.hull < npc.maxHull * 0.25) {
            npc.aiState = 'FLEEING';
            if (!npc.targetId) npc.targetId = playerShip.id;
            return;
        }

        // If player activates Cloaking Device, NPCs lose sensor lock on player
        if (playerCloaked && npc.targetId === playerShip.id) {
            npc.targetId = undefined;
            if (npc.aiState === 'INTERCEPT' || npc.aiState === 'DOGFIGHT') {
                npc.aiState = 'PATROLLING';
            }
        }

        const distToPlayer =
            !playerCloaked && playerBody ? npcBody.position.distanceTo(playerBody.position) : Infinity;

        switch (npc.type) {
            case 'Pirate':
                if (npc.aiState !== 'DOGFIGHT' && npc.aiState !== 'INTERCEPT' && npc.aiState !== 'FLEEING') {
                    if (distToPlayer < 2500) {
                        npc.aiState = 'INTERCEPT';
                        npc.targetId = playerShip.id;
                    } else {
                        const targetTrader = this.npcs.find(
                            n =>
                                n.type === 'Trader' &&
                                npcBody.position.distanceTo(
                                    new CANNON.Vec3(n.position.x, n.position.y, n.position.z)
                                ) < 3000
                        );
                        if (targetTrader) {
                            npc.aiState = 'INTERCEPT';
                            npc.targetId = targetTrader.id;
                        } else {
                            npc.aiState = 'PATROLLING';
                        }
                    }
                } else if (npc.aiState === 'INTERCEPT') {
                    if (npc.targetId === playerShip.id && distToPlayer < 800) {
                        npc.aiState = 'DOGFIGHT';
                    } else if (npc.targetId) {
                        const targetNpc = this.npcs.find(n => n.id === npc.targetId);
                        if (targetNpc) {
                            const dist = npcBody.position.distanceTo(
                                new CANNON.Vec3(targetNpc.position.x, targetNpc.position.y, targetNpc.position.z)
                            );
                            if (dist < 800) npc.aiState = 'DOGFIGHT';
                        } else {
                            npc.aiState = 'PATROLLING';
                        }
                    }
                }
                break;

            case 'Police':
                if (npc.aiState === 'PATROLLING') {
                    if (playerShip.legalStatus !== 'Clean' && distToPlayer < 2000) {
                        npc.aiState = 'INTERCEPT';
                        npc.targetId = playerShip.id;
                        npc.isHostile = true;
                    } else {
                        const hostile = this.npcs.find(
                            n =>
                                n.isHostile &&
                                npcBody.position.distanceTo(
                                    new CANNON.Vec3(n.position.x, n.position.y, n.position.z)
                                ) < 3000
                        );
                        if (hostile) {
                            npc.aiState = 'INTERCEPT';
                            npc.targetId = hostile.id;
                        }
                    }
                } else if (npc.aiState === 'INTERCEPT' || npc.aiState === 'DOGFIGHT') {
                    if (npc.targetId === playerShip.id) {
                        if (playerShip.legalStatus === 'Clean') {
                            npc.aiState = 'PATROLLING';
                            npc.isHostile = false;
                        } else if (distToPlayer < 800) {
                            npc.aiState = 'DOGFIGHT';
                        }
                    } else if (npc.targetId) {
                        const targetNpc = this.npcs.find(n => n.id === npc.targetId);
                        if (!targetNpc) npc.aiState = 'PATROLLING';
                        else {
                            const dist = npcBody.position.distanceTo(
                                new CANNON.Vec3(targetNpc.position.x, targetNpc.position.y, targetNpc.position.z)
                            );
                            if (dist < 800) npc.aiState = 'DOGFIGHT';
                        }
                    }
                }
                break;

            case 'Trader':
                if (npc.aiState !== 'FLEEING' && npc.aiState !== 'DOCKING') {
                    npc.aiState = 'TRAVEL_TO_STATION';
                }
                if (npc.navigationTarget) {
                    const distToStation = npcBody.position.distanceTo(
                        new CANNON.Vec3(npc.navigationTarget.x, npc.navigationTarget.y, npc.navigationTarget.z)
                    );
                    if (distToStation < 300) {
                        this.removeNpc(npc.id);
                        return;
                    }
                }
                break;
        }
    }

    private executeNPCAction(
        npc: NPC,
        npcBody: CANNON.Body,
        playerShip: Ship,
        playerBody: CANNON.Body | null,
        playerCloaked: boolean
    ) {
        let targetPos: CANNON.Vec3 | undefined;

        if (npc.targetId) {
            if (npc.targetId === playerShip.id && playerBody && !playerCloaked) {
                targetPos = playerBody.position;
            } else {
                const targetNpc = this.npcs.find(n => n.id === npc.targetId);
                if (targetNpc) {
                    targetPos = new CANNON.Vec3(
                        targetNpc.position.x,
                        targetNpc.position.y,
                        targetNpc.position.z
                    );
                }
            }
        }

        switch (npc.aiState) {
            case 'TRAVEL_TO_STATION':
                if (npc.navigationTarget) {
                    const dest = new CANNON.Vec3(
                        npc.navigationTarget.x,
                        npc.navigationTarget.y,
                        npc.navigationTarget.z
                    );
                    physicsService3D.steerNpcTowards(npc.id, dest);
                    physicsService3D.applyNpcThrust(npc.id, 0.5);
                }
                break;

            case 'PATROLLING':
                if (npc.type === 'Police' && npc.navigationTarget) {
                    const center = new CANNON.Vec3(
                        npc.navigationTarget.x,
                        npc.navigationTarget.y,
                        npc.navigationTarget.z
                    );
                    const toCenter = center.vsub(npcBody.position);
                    const tangent = toCenter.cross(new CANNON.Vec3(0, 1, 0)).unit();
                    const dest = npcBody.position.vadd(tangent.scale(500));
                    physicsService3D.steerNpcTowards(npc.id, dest);
                    physicsService3D.applyNpcThrust(npc.id, 0.4);
                } else {
                    physicsService3D.applyNpcThrust(npc.id, 0.2);
                    if (Math.random() < 0.02) physicsService3D.applyNpcYaw(npc.id, Math.random() - 0.5);
                }
                break;

            case 'INTERCEPT':
                if (targetPos) {
                    physicsService3D.steerNpcTowards(npc.id, targetPos);
                    physicsService3D.applyNpcThrust(npc.id, 1.0);
                    this.attemptFire(npc, npcBody, targetPos, playerShip.id);
                } else {
                    npc.aiState = 'PATROLLING';
                }
                break;

            case 'DOGFIGHT':
                if (targetPos) {
                    const dist = npcBody.position.distanceTo(targetPos);
                    physicsService3D.steerNpcTowards(npc.id, targetPos);

                    if (dist > 500) physicsService3D.applyNpcThrust(npc.id, 1.0);
                    else if (dist < 200) physicsService3D.applyNpcThrust(npc.id, 0.2);
                    else physicsService3D.applyNpcThrust(npc.id, 0.6);

                    this.attemptFire(npc, npcBody, targetPos, playerShip.id);
                } else {
                    npc.aiState = 'PATROLLING';
                }
                break;

            case 'FLEEING':
                if (targetPos) {
                    const fromThreat = npcBody.position.vsub(targetPos).unit();
                    const fleeDest = npcBody.position.vadd(fromThreat.scale(1000));
                    physicsService3D.steerNpcTowards(npc.id, fleeDest);
                    physicsService3D.applyNpcThrust(npc.id, 1.0);
                } else if (npc.navigationTarget) {
                    const dest = new CANNON.Vec3(
                        npc.navigationTarget.x,
                        npc.navigationTarget.y,
                        npc.navigationTarget.z
                    );
                    physicsService3D.steerNpcTowards(npc.id, dest);
                    physicsService3D.applyNpcThrust(npc.id, 1.0);
                }
                break;
        }
    }

    private attemptFire(npc: NPC, body: CANNON.Body, targetPos: CANNON.Vec3, playerId: string) {
        const toTarget = targetPos.vsub(body.position);
        const dist = toTarget.length();
        if (dist > 1400) return;

        const forward = new CANNON.Vec3(0, 0, -1);
        const worldForward = body.quaternion.vmult(forward);
        const dot = worldForward.dot(toTarget.unit());
        const angle = Math.acos(Math.max(-1, Math.min(1, dot)));

        // Occasional hostile missile launch (gives player E.C.M. real tactical value!)
        if (
            (npc.missiles ?? 0) > 0 &&
            (this.missileCooldowns.get(npc.id) || 0) <= 0 &&
            dist > 450 &&
            dist < 1350 &&
            angle < 0.35 &&
            Math.random() < 0.015
        ) {
            npc.missiles = (npc.missiles ?? 1) - 1;
            this.missileCooldowns.set(npc.id, 14 + Math.random() * 8);
            physicsService3D.fireProjectile(npc.id, 42, 390, 'missile', npc.targetId);
            if (npc.targetId === playerId) {
                audioService.playIncomingMissileAlarm();
            }
            return;
        }

        if ((this.cooldowns.get(npc.id) || 0) > 0 || dist > 1200) return;

        // Fire laser if roughly facing target (within ~15 degrees)
        if (angle < 0.26) {
            const damage = 5;
            physicsService3D.fireProjectile(npc.id, damage, 800, 'laser', npc.targetId);
            this.cooldowns.set(npc.id, 0.5 + Math.random() * 0.5);

            const playerBody = physicsService3D.getShipBody();
            if (playerBody) {
                const rel = body.position.vsub(playerBody.position);
                const playerDist = rel.length();
                if (playerDist < 1600) {
                    const localRight = playerBody.quaternion.vmult(new CANNON.Vec3(1, 0, 0));
                    const lateral = rel.dot(localRight);
                    audioService.playLaserSound('npc', {
                        pan: Math.max(-0.85, Math.min(0.85, lateral / 700)),
                        gain: Math.max(0.15, Math.min(0.85, 1 - playerDist / 1600)),
                    });
                }
            }
        }
    }
}

export const aiService = new AIService();
