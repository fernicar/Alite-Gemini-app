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
        const targetType = targetBody.userData?.type;

        if (targetType === 'celestial') {
          projectileBody.userData.shouldRemove = true;
          return;
        }

        if (targetType === 'npc' || targetType === 'player') {
          const projectileData = projectileBody.userData.data as Projectile;
          const shipData = targetBody.userData.data as NPC | Ship;

          if (projectileData.ownerId === shipData.id) return;

          this.collisionSubscribers.forEach(cb =>
            cb({
              projectile: projectileData,
              target: shipData,
            })
          );

          projectileBody.userData.shouldRemove = true;
        }
      }
    });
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

    (this.shipBody as any).userData = { type: 'player', data: ship };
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
        COLLISION_GROUPS.PROJ_PLAYER,
    });

    const randomAngle = Math.random() * Math.PI * 2;
    body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), randomAngle);

    (body as any).userData = { type: 'npc', data: npc };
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
    // Slightly inset station collision radius so ships can glide right up to the docking bay entrance
    const colRadius = celestial.type === 'Station' ? celestial.radius * 0.78 : celestial.radius;
    const shape = new CANNON.Sphere(colRadius);
    const body = new CANNON.Body({
      mass: 0,
      shape,
      position: new CANNON.Vec3(celestial.position.x, celestial.position.y || 0, celestial.position.z),
      collisionFilterGroup: COLLISION_GROUPS.OBSTACLE,
      collisionFilterMask:
        COLLISION_GROUPS.PLAYER |
        COLLISION_GROUPS.NPC |
        COLLISION_GROUPS.PROJ_PLAYER |
        COLLISION_GROUPS.PROJ_NPC,
    });
    (body as any).userData = { type: 'celestial', data: celestial };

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
    direction?: THREE.Vector3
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
        : COLLISION_GROUPS.PLAYER | COLLISION_GROUPS.OBSTACLE,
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
      remainingLife: type === 'missile' ? 6500 : 2200,
      targetId,
    };

    (projectileBody as any).userData = {
      type: 'projectile',
      data: projectileData,
      shouldRemove: false,
      baseSpeed: speed,
    };

    this.world.addBody(projectileBody);
    this.projectiles.set(projectileId, { body: projectileBody, data: projectileData });

    this.notify();
  }

  public getProjectiles(): Projectile[] {
    return Array.from(this.projectiles.values()).map(p => p.data);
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

  public update(deltaTime: number) {
    // Guide active homing missiles in 3D before stepping physics
    this.projectiles.forEach(p => {
      if (p.data.type !== 'missile' || !p.data.targetId) return;
      const targetBody =
        this.shipBody && (this.shipBody as any).userData?.data?.id === p.data.targetId
          ? this.shipBody
          : this.npcBodies.get(p.data.targetId);
      if (!targetBody) return;

      const toTarget = targetBody.position.vsub(p.body.position);
      const dist = toTarget.length();
      if (dist < 1e-3) return;
      toTarget.scale(1 / dist, toTarget);

      const speed = Math.max(p.body.velocity.length(), (p.body as any).userData.baseSpeed || 460);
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
