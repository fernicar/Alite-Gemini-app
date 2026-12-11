import * as CANNON from 'cannon-es';
import { Ship, NPC, Celestial, Projectile } from '../types';
import { SHIPS_FOR_SALE } from '../data/ships';
import * as THREE from 'three';

const COLLISION_GROUPS = {
  PLAYER: 1,
  NPC: 2,
  OBSTACLE: 4, // Planets, Stations
  PROJ_PLAYER: 8,
  PROJ_NPC: 16,
};

class PhysicsService3D {
  private world: CANNON.World;
  public shipBody: CANNON.Body | null = null;
  private npcBodies = new Map<string, CANNON.Body>();
  private projectiles = new Map<string, { body: CANNON.Body; data: Projectile }>();
  private projectileCounter = 0;
  private subscribers: (() => void)[] = [];
  private collisionSubscribers: ((collision: { projectile: Projectile; target: NPC | Ship }) => void)[] = [];

  // Safety queue for bodies to remove after step
  private bodiesToRemove: CANNON.Body[] = [];
  private isStepping = false;

  // Full 6-DOF 3D flight
  private linearFactor = new CANNON.Vec3(1, 1, 1);
  private angularFactor = new CANNON.Vec3(1, 1, 1);

  private topSpeedMultiplier = 1;
  private turnRateMultiplier = 1;

  constructor() {
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, 0, 0),
    });

    this.world.broadphase = new CANNON.NaiveBroadphase();

    this.world.addEventListener('beginContact', (event: { bodyA: CANNON.Body; bodyB: CANNON.Body }) => {
      const bodyA = event.bodyA as any;
      const bodyB = event.bodyB as any;

      let projectileBody: any = null;
      let targetBody: any = null;

      if (bodyA.userData?.type === 'projectile') {
        projectileBody = bodyA;
        targetBody = bodyB;
      } else if (bodyB.userData?.type === 'projectile') {
        projectileBody = bodyB;
        targetBody = bodyA;
      }

      if (projectileBody && targetBody) {
        this.triggerProjectileHit(projectileBody, targetBody);
      }
    });
  }

  private triggerProjectileHit(projectileBody: any, targetBody: any): boolean {
    if (!projectileBody?.userData || projectileBody.userData.shouldRemove) return false;
    const targetType = targetBody?.userData?.type;

    if (targetType === 'celestial') {
      projectileBody.userData.shouldRemove = true;
      return true;
    }

    if (targetType === 'npc' || targetType === 'player') {
      const projectileData = projectileBody.userData.data as Projectile;
      const shipData = targetBody.userData.data as NPC | Ship;

      if (projectileData.ownerId === shipData.id) return false;

      projectileBody.userData.shouldRemove = true;

      this.collisionSubscribers.forEach(cb =>
        cb({
          projectile: projectileData,
          target: shipData,
        })
      );

      return true;
    }

    return false;
  }

  /**
   * Computes squared distance from point P to line segment AB without Math.sqrt.
   * Used for swept Continuous Collision Detection (CCD) and missile proximity fuzes.
   */
  private pointToSegmentDistanceSq(
    px: number,
    py: number,
    pz: number,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number
  ): number {
    const abx = bx - ax;
    const aby = by - ay;
    const abz = bz - az;
    const apx = px - ax;
    const apy = py - ay;
    const apz = pz - az;
    const abLenSq = abx * abx + aby * aby + abz * abz;
    let t = 0;
    if (abLenSq > 1e-8) {
      t = (apx * abx + apy * aby + apz * abz) / abLenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
    }
    const dx = ax + abx * t - px;
    const dy = ay + aby * t - py;
    const dz = az + abz * t - pz;
    return dx * dx + dy * dy + dz * dz;
  }

  public updateShipPerformance(params: { topSpeedMultiplier: number; turnRateMultiplier: number }) {
    this.topSpeedMultiplier = params.topSpeedMultiplier;
    this.turnRateMultiplier = params.turnRateMultiplier;
  }

  public getPerformanceMultipliers() {
    return {
      topSpeedMultiplier: this.topSpeedMultiplier,
      turnRateMultiplier: this.turnRateMultiplier,
    };
  }

  public onCollision(
    callback: (collision: { projectile: Projectile; target: NPC | Ship }) => void
  ): () => void {
    this.collisionSubscribers.push(callback);
    return () => {
      this.collisionSubscribers = this.collisionSubscribers.filter(cb => cb !== callback);
    };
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

  private calculateHitboxRadius(shipType: string): number {
    const lower = shipType.toLowerCase();
    if (lower.includes('python') || lower.includes('anaconda')) return 14;
    if (lower.includes('adder') || lower.includes('sidewinder')) return 8;
    return 10;
  }

  public initializeShip(ship: Ship, initialYawRad: number = 0) {
    if (this.shipBody) {
      this.removeBody(this.shipBody);
    }

    const shipSpec = SHIPS_FOR_SALE.find(s => s.type === ship.type)?.spec;
    const mass = shipSpec ? shipSpec.mass : 120;

    const radius = this.calculateHitboxRadius(ship.type);
    const shape = new CANNON.Sphere(radius);

    this.shipBody = new CANNON.Body({
      mass,
      shape,
      position: new CANNON.Vec3(ship.position.x, ship.position.y || 0, ship.position.z),
      velocity: new CANNON.Vec3(ship.velocity.x || 0, ship.velocity.y || 0, ship.velocity.z || 0),
      linearDamping: 0.42,
      angularDamping: 0.85,
      linearFactor: this.linearFactor,
      angularFactor: this.angularFactor,
      collisionFilterGroup: COLLISION_GROUPS.PLAYER,
      collisionFilterMask:
        COLLISION_GROUPS.NPC | COLLISION_GROUPS.OBSTACLE | COLLISION_GROUPS.PROJ_NPC,
    });

    if (initialYawRad !== 0) {
      this.shipBody.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), initialYawRad);
    }

    (this.shipBody as any).userData = { type: 'player', data: ship, radius };
    this.world.addBody(this.shipBody);
  }

  public initializeNpc(npc: NPC) {
    const shipSpec = SHIPS_FOR_SALE.find(s => s.type === npc.shipType)?.spec;
    const mass = shipSpec ? shipSpec.mass : 110;

    const radius = this.calculateHitboxRadius(npc.shipType);
    const shape = new CANNON.Sphere(radius);

    const body = new CANNON.Body({
      mass,
      shape,
      position: new CANNON.Vec3(npc.position.x, npc.position.y || 0, npc.position.z),
      linearDamping: 0.48,
      angularDamping: 0.9,
      linearFactor: this.linearFactor,
      angularFactor: this.angularFactor,
      collisionFilterGroup: COLLISION_GROUPS.NPC,
      collisionFilterMask:
        COLLISION_GROUPS.PLAYER |
        COLLISION_GROUPS.NPC |
        COLLISION_GROUPS.OBSTACLE |
        COLLISION_GROUPS.PROJ_PLAYER |
        COLLISION_GROUPS.PROJ_NPC,
    });

    const randomAngle = Math.random() * Math.PI * 2;
    body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), randomAngle);

    (body as any).userData = { type: 'npc', data: npc, radius };
    this.world.addBody(body);
    this.npcBodies.set(npc.id, body);
  }

  public removeNpcBody(npcId: string) {
    const body = this.npcBodies.get(npcId);
    if (body) {
      this.removeBody(body);
      this.npcBodies.delete(npcId);
    }
  }

  public initializeCelestialBody(celestial: Celestial) {
    const isStation = celestial.type === 'Station';
    const colRadius = isStation ? celestial.radius * 0.72 : celestial.radius;

    const body = new CANNON.Body({
      mass: 0,
      position: new CANNON.Vec3(celestial.position.x, celestial.position.y || 0, celestial.position.z),
      collisionFilterGroup: COLLISION_GROUPS.OBSTACLE,
      collisionFilterMask:
        COLLISION_GROUPS.PLAYER |
        COLLISION_GROUPS.NPC |
        COLLISION_GROUPS.PROJ_PLAYER |
        COLLISION_GROUPS.PROJ_NPC,
    });

    if (isStation) {
      // Compound station hull: aft core backstop + 4 outer perimeter hull lobes around the -Z face.
      // Leaves the central -Z docking bay cavity unobstructed past at least a full spacecraft length
      // while keeping the outer station walls and deep inner airlock solid.
      const r = celestial.radius;
      body.addShape(new CANNON.Sphere(r * 0.43), new CANNON.Vec3(0, 0, r * 0.23));
      const lobeOffsetXY = r * 0.48;
      const lobeOffsetZ = -r * 0.43;
      const lobeRadius = r * 0.25;
      body.addShape(new CANNON.Sphere(lobeRadius), new CANNON.Vec3(lobeOffsetXY, 0, lobeOffsetZ));
      body.addShape(new CANNON.Sphere(lobeRadius), new CANNON.Vec3(-lobeOffsetXY, 0, lobeOffsetZ));
      body.addShape(new CANNON.Sphere(lobeRadius), new CANNON.Vec3(0, lobeOffsetXY, lobeOffsetZ));
      body.addShape(new CANNON.Sphere(lobeRadius), new CANNON.Vec3(0, -lobeOffsetXY, lobeOffsetZ));
    } else {
      body.addShape(new CANNON.Sphere(colRadius));
    }

    (body as any).userData = { type: 'celestial', data: celestial, radius: colRadius };

    this.world.addBody(body);
    this.npcBodies.set(celestial.id, body);
  }

  public applyNpcThrust(npcId: string, amount: number) {
    const body = this.npcBodies.get(npcId);
    if (!body) return;

    const npcData = (body as any).userData.data as NPC;
    const shipSpec = SHIPS_FOR_SALE.find(s => s.type === npcData.shipType)?.spec;
    const mass = shipSpec ? shipSpec.mass : 100;

    const localForward = new CANNON.Vec3(0, 0, -1);
    const worldForward = body.quaternion.vmult(localForward);

    const force = mass * 210 * amount;
    body.applyForce(worldForward.scale(force));

    // Speed clamp for NPCs
    const maxSpeed = (shipSpec?.speed || 260) * 0.85;
    if (body.velocity.length() > maxSpeed) {
      body.velocity.normalize();
      body.velocity.scale(maxSpeed, body.velocity);
    }
  }

  // Full 3D steering using smooth quaternion angular velocity toward target
  public steerNpcTowards(npcId: string, targetPos: CANNON.Vec3) {
    const body = this.npcBodies.get(npcId);
    if (!body) return;

    const toTarget = targetPos.vsub(body.position);
    const dist = toTarget.length();
    if (dist < 1e-4) return;
    toTarget.scale(1 / dist, toTarget);

    const localForward = new CANNON.Vec3(0, 0, -1);
    const currentForward = body.quaternion.vmult(localForward);

    const rotationAxis = currentForward.cross(toTarget);
    const sinAngle = rotationAxis.length();
    if (sinAngle > 1e-4) {
      rotationAxis.scale(1 / sinAngle, rotationAxis);
      const dot = Math.max(-1, Math.min(1, currentForward.dot(toTarget)));
      const angle = Math.acos(dot);
      const turnRate = Math.min(2.2, angle * 2.4);
      body.angularVelocity.set(
        rotationAxis.x * turnRate,
        rotationAxis.y * turnRate,
        rotationAxis.z * turnRate
      );
    } else {
      body.angularVelocity.scale(0.85, body.angularVelocity);
    }
  }

  public applyNpcYaw(npcId: string, amount: number) {
    const body = this.npcBodies.get(npcId);
    if (!body) return;

    const localUp = new CANNON.Vec3(0, 1, 0);
    const worldUp = body.quaternion.vmult(localUp);
    body.angularVelocity.set(
      worldUp.x * amount * 1.4,
      worldUp.y * amount * 1.4,
      worldUp.z * amount * 1.4
    );
  }

  public fireProjectile(
    ownerId: string,
    damage: number,
    speed: number = 950,
    type: 'laser' | 'missile' = 'laser',
    targetId?: string,
    direction?: THREE.Vector3,
    meta?: { color?: number; isMining?: boolean; ecmResistant?: boolean }
  ) {
    let ownerBody: CANNON.Body | null = null;
    let isPlayer = false;

    if (this.shipBody && (this.shipBody as any).userData.data.id === ownerId) {
      ownerBody = this.shipBody;
      isPlayer = true;
    } else {
      ownerBody = this.npcBodies.get(ownerId) || null;
    }

    if (!ownerBody) return;

    const localForward = new CANNON.Vec3(0, 0, -1);
    let worldForward: CANNON.Vec3;

    if (direction) {
      worldForward = new CANNON.Vec3(direction.x, direction.y, direction.z).unit();
    } else {
      worldForward = ownerBody.quaternion.vmult(localForward);
    }

    const spawnOffset = 18;
    const spawnPos = ownerBody.position.vadd(worldForward.scale(spawnOffset));

    const projectileBody = new CANNON.Body({
      mass: 0.1,
      shape: new CANNON.Sphere(type === 'missile' ? 4.5 : 3.2),
      position: spawnPos,
      linearDamping: 0,
      linearFactor: this.linearFactor,
      collisionFilterGroup: isPlayer ? COLLISION_GROUPS.PROJ_PLAYER : COLLISION_GROUPS.PROJ_NPC,
      collisionFilterMask: isPlayer
        ? COLLISION_GROUPS.NPC | COLLISION_GROUPS.OBSTACLE
        : COLLISION_GROUPS.PLAYER | COLLISION_GROUPS.NPC | COLLISION_GROUPS.OBSTACLE,
    });

    projectileBody.collisionResponse = false;

    const muzzleVelocity = worldForward.scale(speed);
    projectileBody.velocity = ownerBody.velocity.vadd(muzzleVelocity);

    const projectileId = `proj-${this.projectileCounter++}`;

    const euler = new CANNON.Vec3();
    ownerBody.quaternion.toEuler(euler);

    const projectileData: Projectile = {
      id: projectileId,
      ownerId,
      position: { x: spawnPos.x, y: spawnPos.y, z: spawnPos.z },
      velocity: {
        x: projectileBody.velocity.x,
        y: projectileBody.velocity.y,
        z: projectileBody.velocity.z,
      },
      angle: euler.y,
      type,
      damage,
      remainingLife: type === 'missile' ? 7500 : 2200,
      targetId,
      color: meta?.color,
      isMining: meta?.isMining,
      ecmResistant: meta?.ecmResistant,
    };

    (projectileBody as any).userData = {
      type: 'projectile',
      data: projectileData,
      shouldRemove: false,
      baseSpeed: speed,
      radius: type === 'missile' ? 4.5 : 3.2,
      prevPos: { x: spawnPos.x, y: spawnPos.y, z: spawnPos.z },
    };

    this.world.addBody(projectileBody);
    this.projectiles.set(projectileId, { body: projectileBody, data: projectileData });

    this.notify();
  }

  public getProjectiles(): Projectile[] {
    return Array.from(this.projectiles.values()).map(p => p.data);
  }

  /**
   * Destroys missiles within radius (used by E.C.M. System & Energy Bomb).
   * Respects ecmResistant missiles (from E.C.M. Jammer) when triggered by ECM.
   */
  public destroyMissilesInRadius(
    origin: { x: number; y: number; z: number },
    radius: number,
    respectEcmJammer: boolean = true
  ): { destroyedPositions: { x: number; y: number; z: number }[] } {
    const radiusSq = radius * radius;
    const destroyedPositions: { x: number; y: number; z: number }[] = [];

    this.projectiles.forEach(p => {
      if (p.data.type !== 'missile') return;
      if (respectEcmJammer && p.data.ecmResistant) return;
      const dx = p.body.position.x - origin.x;
      const dy = p.body.position.y - origin.y;
      const dz = p.body.position.z - origin.z;
      if (dx * dx + dy * dy + dz * dz <= radiusSq) {
        (p.body as any).userData.shouldRemove = true;
        destroyedPositions.push({
          x: p.body.position.x,
          y: p.body.position.y,
          z: p.body.position.z,
        });
      }
    });

    return { destroyedPositions };
  }

  /**
   * Returns true if any hostile missile is currently homing on the specified ship ID.
   */
  public hasIncomingMissile(targetId: string): boolean {
    for (const p of this.projectiles.values()) {
      if (
        p.data.type === 'missile' &&
        p.data.targetId === targetId &&
        p.data.ownerId !== targetId &&
        !(p.body as any).userData?.shouldRemove
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Retro Rockets burst: instantly reverses player velocity & imparts strong aft thrust.
   */
  public applyRetroRocketsBurst(burstSpeed: number = 420): boolean {
    if (!this.shipBody) return false;
    const localBackward = new CANNON.Vec3(0, 0, 1);
    const worldBackward = this.shipBody.quaternion.vmult(localBackward);
    this.shipBody.velocity.copy(worldBackward.scale(burstSpeed));
    return true;
  }

  public removeBody(body: CANNON.Body | null) {
    if (body) {
      if (this.isStepping) {
        this.bodiesToRemove.push(body);
      } else {
        this.world.removeBody(body);
      }
    }
  }

  public clearAllProjectiles() {
    this.projectiles.forEach(p => {
      this.removeBody(p.body);
    });
    this.projectiles.clear();
  }

  private playerCloaked = false;

  public setPlayerCloaked(cloaked: boolean) {
    this.playerCloaked = cloaked;
  }

  public update(deltaTime: number) {
    // Capture pre-step projectile positions for swept CCD & guide active homing missiles
    this.projectiles.forEach(p => {
      const ud = (p.body as any).userData;
      if (ud?.prevPos) {
        ud.prevPos.x = p.body.position.x;
        ud.prevPos.y = p.body.position.y;
        ud.prevPos.z = p.body.position.z;
      }

      if (p.data.type !== 'missile' || !p.data.targetId) return;
      const isTargetingPlayer =
        this.shipBody && (this.shipBody as any).userData?.data?.id === p.data.targetId;
      // Cloaking Device breaks incoming missile homing lock
      if (isTargetingPlayer && this.playerCloaked) return;

      const targetBody = isTargetingPlayer
        ? this.shipBody
        : this.npcBodies.get(p.data.targetId);
      if (!targetBody) return;

      const toTarget = targetBody.position.vsub(p.body.position);
      const distSq = toTarget.lengthSquared();
      if (distSq < 1e-6) return;
      toTarget.scale(1 / Math.sqrt(distSq), toTarget);

      const speed = Math.max(p.body.velocity.length(), ud.baseSpeed || 460);
      const desiredVel = toTarget.scale(speed);
      const steerBlend = Math.min(1, deltaTime * 5.2);
      p.body.velocity.set(
        THREE.MathUtils.lerp(p.body.velocity.x, desiredVel.x, steerBlend),
        THREE.MathUtils.lerp(p.body.velocity.y, desiredVel.y, steerBlend),
        THREE.MathUtils.lerp(p.body.velocity.z, desiredVel.z, steerBlend)
      );
    });

    this.isStepping = true;
    this.world.step(1 / 60, deltaTime, 10);
    this.isStepping = false;

    while (this.bodiesToRemove.length > 0) {
      const body = this.bodiesToRemove.pop();
      if (body) this.world.removeBody(body);
    }

    // Swept segment-sphere CCD & missile proximity fuze (pure squared-distance, no Math.sqrt)
    const playerShipId = this.shipBody ? (this.shipBody as any).userData?.data?.id : null;
    const playerRadius = this.shipBody ? ((this.shipBody as any).userData?.radius ?? 10) : 10;

    this.projectiles.forEach(p => {
      const ud = (p.body as any).userData;
      if (!ud || ud.shouldRemove) return;

      const ax = ud.prevPos?.x ?? p.body.position.x;
      const ay = ud.prevPos?.y ?? p.body.position.y;
      const az = ud.prevPos?.z ?? p.body.position.z;
      const bx = p.body.position.x;
      const by = p.body.position.y;
      const bz = p.body.position.z;

      const isMissile = p.data.type === 'missile';
      const impactRadius = ud.radius ?? (isMissile ? 4.5 : 3.2);
      // Missiles carry a proximity warhead against their locked target so they detonate on close pass instead of orbiting
      const proximityRadius = 9;

      // 1. Check player ship
      if (this.shipBody && p.data.ownerId !== playerShipId) {
        const pad = isMissile && p.data.targetId === playerShipId ? proximityRadius : impactRadius;
        const triggerR = playerRadius + pad;
        const distSq = this.pointToSegmentDistanceSq(
          this.shipBody.position.x,
          this.shipBody.position.y,
          this.shipBody.position.z,
          ax,
          ay,
          az,
          bx,
          by,
          bz
        );
        if (distSq <= triggerR * triggerR) {
          this.triggerProjectileHit(p.body, this.shipBody);
          return;
        }
      }

      // 2. Check NPCs & celestials
      for (const [bodyId, targetBody] of this.npcBodies) {
        const targetUd = (targetBody as any).userData;
        if (!targetUd) continue;
        if (targetUd.type === 'npc' && bodyId === p.data.ownerId) continue;

        const targetRadius = targetUd.radius ?? 10;
        const pad =
          targetUd.type === 'npc' && isMissile && p.data.targetId === bodyId
            ? proximityRadius
            : impactRadius;
        const triggerR = targetRadius + pad;

        const distSq = this.pointToSegmentDistanceSq(
          targetBody.position.x,
          targetBody.position.y,
          targetBody.position.z,
          ax,
          ay,
          az,
          bx,
          by,
          bz
        );
        if (distSq <= triggerR * triggerR) {
          this.triggerProjectileHit(p.body, targetBody);
          break;
        }
      }
    });

    const projectilesToRemove: string[] = [];
    this.projectiles.forEach((p, id) => {
      p.data.remainingLife -= deltaTime * 1000;
      if (p.data.remainingLife <= 0 || (p.body as any).userData.shouldRemove) {
        projectilesToRemove.push(id);
      } else {
        p.data.position.x = p.body.position.x;
        p.data.position.y = p.body.position.y;
        p.data.position.z = p.body.position.z;

        p.data.velocity.x = p.body.velocity.x;
        p.data.velocity.y = p.body.velocity.y;
        p.data.velocity.z = p.body.velocity.z;

        const euler = new CANNON.Vec3();
        p.body.quaternion.toEuler(euler);
        p.data.angle = euler.y;
      }
    });

    projectilesToRemove.forEach(id => {
      const p = this.projectiles.get(id);
      if (p) {
        this.removeBody(p.body);
        this.projectiles.delete(id);
      }
    });

    this.notify();
  }

  public getShipBody(): CANNON.Body | null {
    return this.shipBody;
  }

  public getNpcBody(npcId: string): CANNON.Body | undefined {
    return this.npcBodies.get(npcId);
  }
}

export const physicsService3D = new PhysicsService3D();
