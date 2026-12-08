import { physicsService3D } from './physicsService3D';
import { settingsService } from './settingsService';
import { SHIPS_FOR_SALE } from '../data/ships';
import * as CANNON from 'cannon-es';
import * as THREE from 'three';

export type FlightControlMode = 'COMBAT' | 'LANDING';

export interface VirtualStickState {
  /** Raw normalized pointer offset from viewport center (-1..1). */
  rawX: number;
  rawY: number;
  /** Deadzone-filtered steering output (-1..1). */
  steerX: number;
  steerY: number;
  /** True while pointer is inside the active 3D viewport. */
  active: boolean;
  /** Target throttle setting (-0.4..1.0). */
  throttle: number;
  /** Active mode: COMBAT (agile dogfight) vs LANDING (precision roll/translation). */
  mode: FlightControlMode;
}

const DEADZONE = 0.085;

/**
 * 6-DOF Mouse Virtual-Joystick + Keyboard Flight Controller for ALITE.
 *
 * - No Pointer Lock required (works cleanly in browser iframes & alongside UI).
 * - No middle mouse button required:
 *     Left Click  -> Fire lasers (handled in SystemView)
 *     Right Click -> Arm / launch missile (handled in SystemView)
 *     Scroll Wheel -> Fine throttle adjustment (-40%..100%)
 * - Two flight modes toggled with Tab (or HUD button):
 *     COMBAT  -> Full agility pitch/yaw/roll + fast throttle
 *     LANDING -> Precision damped roll & micro-thrusters (R/F vertical, Q/E roll)
 *                designed for matching the Coriolis / Dodec / Icosaeder docking slot.
 */
class PlayerController3D {
  public visualRoll = 0;

  private rawMouseX = 0;
  private rawMouseY = 0;
  private mouseActive = false;
  private throttle = 0; // -0.4 to 1.0
  private mode: FlightControlMode = 'COMBAT';
  private subscribers: (() => void)[] = [];

  public init() {
    this.rawMouseX = 0;
    this.rawMouseY = 0;
    this.mouseActive = false;
    this.throttle = 0;
  }

  public destroy() {
    this.mouseActive = false;
    this.rawMouseX = 0;
    this.rawMouseY = 0;
  }

  public subscribe(cb: () => void): () => void {
    this.subscribers.push(cb);
    return () => {
      this.subscribers = this.subscribers.filter(fn => fn !== cb);
    };
  }

  private notify() {
    this.subscribers.forEach(cb => cb());
  }

  public getMode(): FlightControlMode {
    return this.mode;
  }

  public setMode(nextMode: FlightControlMode) {
    if (this.mode === nextMode) return;
    this.mode = nextMode;
    if (nextMode === 'LANDING' && this.throttle > 0.35) {
      this.throttle = 0.25;
    }
    this.notify();
  }

  public toggleMode(): FlightControlMode {
    const next: FlightControlMode = this.mode === 'COMBAT' ? 'LANDING' : 'COMBAT';
    this.setMode(next);
    return next;
  }

  public getThrottle(): number {
    return this.throttle;
  }

  public setThrottle(val: number) {
    const maxT = this.mode === 'LANDING' ? 0.5 : 1.0;
    this.throttle = THREE.MathUtils.clamp(val, -0.4, maxT);
  }

  public adjustThrottle(delta: number) {
    this.setThrottle(this.throttle + delta);
  }

  public fullStop() {
    this.throttle = 0;
  }

  public setPointerNormalized(normX: number, normY: number) {
    this.rawMouseX = THREE.MathUtils.clamp(normX, -1, 1);
    this.rawMouseY = THREE.MathUtils.clamp(normY, -1, 1);
    this.mouseActive = true;
  }

  public clearPointer() {
    this.mouseActive = false;
    this.rawMouseX = 0;
    this.rawMouseY = 0;
  }

  private applyDeadzone(v: number): number {
    const abs = Math.abs(v);
    if (abs <= DEADZONE) return 0;
    const scaled = (abs - DEADZONE) / (1 - DEADZONE);
    // Gentle non-linear curve for fine center precision + snappy outer deflection
    return Math.sign(v) * Math.pow(scaled, 1.35);
  }

  public getVirtualStickState(): VirtualStickState {
    const steerX = this.mouseActive ? this.applyDeadzone(this.rawMouseX) : 0;
    const steerY = this.mouseActive ? this.applyDeadzone(this.rawMouseY) : 0;
    return {
      rawX: this.mouseActive ? this.rawMouseX : 0,
      rawY: this.mouseActive ? this.rawMouseY : 0,
      steerX,
      steerY,
      active: this.mouseActive,
      throttle: this.throttle,
      mode: this.mode,
    };
  }

  public handlePlayerInput(pressedKeys: Set<string>, deltaTime: number = 1 / 60) {
    const shipBody = physicsService3D.getShipBody();
    if (!shipBody) return;

    const shipData = (shipBody as any).userData?.data;
    const shipSpec = SHIPS_FOR_SALE.find(sfs => sfs.type === shipData?.type)?.spec;
    const mass = shipSpec ? shipSpec.mass : 120;
    const baseSpeed = shipSpec ? shipSpec.speed : 280;
    const baseTurnDeg = shipSpec ? shipSpec.turnRate : 70;

    const settings = settingsService.getSettings();
    const isLanding = this.mode === 'LANDING';
    const sensitivity = settings.mouseSensitivity * (isLanding ? 0.42 : 1.0);
    const { topSpeedMultiplier, turnRateMultiplier } = physicsService3D.getPerformanceMultipliers();

    // --- 1. Throttle (W/S smoothly adjust cruise throttle; X full-stops) ---
    const throttleStep = (isLanding ? 0.65 : 1.25) * deltaTime;
    if (pressedKeys.has('w')) {
      this.adjustThrottle(throttleStep);
    }
    if (pressedKeys.has('s')) {
      this.adjustThrottle(-throttleStep);
    }
    if (pressedKeys.has('x')) {
      this.fullStop();
    }

    // --- 2. Rotational Inputs (Mouse Virtual Joystick + Keyboard) ---
    const stick = this.getVirtualStickState();
    const pitchSign = settings.invertPitch ? 1 : -1;

    let pitchInput = stick.steerY * pitchSign * sensitivity;
    let yawInput = 0;
    let rollInput = 0;

    if (isLanding) {
      // LANDING MODE: Mouse controls fine Pitch + Yaw; A/D & Q/E give precision Roll for slot matching!
      yawInput = -stick.steerX * sensitivity * 0.85;
      if (pressedKeys.has('a') || pressedKeys.has('q')) rollInput += 0.72;
      if (pressedKeys.has('d') || pressedKeys.has('e')) rollInput -= 0.72;
    } else if (settings.mouseSteeringAxis === 'roll') {
      // CLASSIC ELITE MODE: Mouse X rolls, Mouse Y pitches; A/D or Q/E yaws
      rollInput = -stick.steerX * sensitivity * 1.15;
      if (pressedKeys.has('a') || pressedKeys.has('q')) yawInput += 0.9;
      if (pressedKeys.has('d') || pressedKeys.has('e')) yawInput -= 0.9;
    } else {
      // MODERN DOGFIGHT MODE: Mouse X yaws, Mouse Y pitches; A/D or Q/E rolls
      yawInput = -stick.steerX * sensitivity;
      if (pressedKeys.has('a') || pressedKeys.has('q')) rollInput += 1.0;
      if (pressedKeys.has('d') || pressedKeys.has('e')) rollInput -= 1.0;
    }

    // Pure-Keyboard Arrow Key Fallback (always active for laptop/trackpad flight)
    const keyTurnScale = isLanding ? 0.45 : 0.92;
    if (pressedKeys.has('arrowup')) pitchInput += keyTurnScale * pitchSign * -1;
    if (pressedKeys.has('arrowdown')) pitchInput += keyTurnScale * pitchSign;
    if (pressedKeys.has('arrowleft')) {
      if (settings.mouseSteeringAxis === 'roll' && !isLanding) rollInput += keyTurnScale;
      else yawInput += keyTurnScale;
    }
    if (pressedKeys.has('arrowright')) {
      if (settings.mouseSteeringAxis === 'roll' && !isLanding) rollInput -= keyTurnScale;
      else yawInput -= keyTurnScale;
    }

    pitchInput = THREE.MathUtils.clamp(pitchInput, -1.4, 1.4);
    yawInput = THREE.MathUtils.clamp(yawInput, -1.4, 1.4);
    rollInput = THREE.MathUtils.clamp(rollInput, -1.4, 1.4);

    // Visual subtle banking indicator (used for chase cam roll feel)
    this.visualRoll = THREE.MathUtils.lerp(this.visualRoll, -yawInput * 0.28, 0.12);

    // Convert local Pitch (X), Yaw (Y), Roll (Z) rates to world angular velocity
    const baseRadPerSec = THREE.MathUtils.degToRad(baseTurnDeg) * 1.45 * turnRateMultiplier;
    const localAngVel = new CANNON.Vec3(
      pitchInput * baseRadPerSec * 0.85,
      yawInput * baseRadPerSec * 0.85,
      rollInput * baseRadPerSec * 1.15
    );
    const worldAngVel = shipBody.quaternion.vmult(localAngVel);
    shipBody.angularVelocity.copy(worldAngVel);

    // --- 3. Linear Thrust + Docking Translation Thrusters (R/F vertical, Z/C-free lateral) ---
    const localForward = new CANNON.Vec3(0, 0, -1);
    const localUp = new CANNON.Vec3(0, 1, 0);
    const localRight = new CANNON.Vec3(1, 0, 0);

    const worldForward = shipBody.quaternion.vmult(localForward);
    const worldUp = shipBody.quaternion.vmult(localUp);
    const worldRight = shipBody.quaternion.vmult(localRight);

    const maxSpeed = baseSpeed * topSpeedMultiplier * (isLanding ? 0.45 : 1.0);
    const targetForwardSpeed = this.throttle * maxSpeed;

    // Flight-Assist velocity servo: smoothly drives ship toward desired forward velocity
    // while damping sideways drift so 3D space flight feels crisp and controllable.
    const desiredVel = worldForward.scale(targetForwardSpeed);

    // Vertical & lateral maneuvering thrusters (R/F up/down; in Landing mode Shift+A/D or Z/G strafe)
    const maneuverSpeed = isLanding ? 55 : 75;
    if (pressedKeys.has('r')) {
      desiredVel.vadd(worldUp.scale(maneuverSpeed), desiredVel);
    }
    if (pressedKeys.has('f')) {
      desiredVel.vadd(worldUp.scale(-maneuverSpeed), desiredVel);
    }
    if (isLanding && pressedKeys.has('shift')) {
      if (pressedKeys.has('a')) desiredVel.vadd(worldRight.scale(-maneuverSpeed), desiredVel);
      if (pressedKeys.has('d')) desiredVel.vadd(worldRight.scale(maneuverSpeed), desiredVel);
    }

    const responsiveness = isLanding ? 4.2 : 3.2;
    const velError = desiredVel.vsub(shipBody.velocity);
    const accelForce = velError.scale(mass * responsiveness);
    shipBody.applyForce(accelForce);

    // Hard safety speed cap
    const curSpeed = shipBody.velocity.length();
    if (curSpeed > maxSpeed * 1.15) {
      shipBody.velocity.scale((maxSpeed * 1.15) / curSpeed, shipBody.velocity);
    }
  }
}

export const playerController3D = new PlayerController3D();
