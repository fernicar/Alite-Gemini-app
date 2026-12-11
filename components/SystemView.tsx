import React, { useMemo, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as CANNON from 'cannon-es';
import { Ship, StarSystem, Salvage, Projectile, VisualEffect } from '../types';
import { NpcEntity, CelestialEntity, Target } from '../App';
import { ShipStatusPanel } from './ShipStatusPanel';
import { FireIcon, SalvageIcon } from './icons';
import { TargetInfoPanel } from './TargetInfoPanel';
import { SystemViewHUD } from './SystemViewHUD';
import {
  playerController3D,
  FlightControlMode,
  STATION_ROLL_RAD_PER_SEC,
} from '../services/playerController3D';
import {
  createShipMesh,
  createStationMesh,
  createSalvageMesh,
  createMissileMesh,
  disposeObject3D,
} from '../utils/ship3d';
import { getModelCatalogEntry } from '../data/shipMapping';
import { planetStationGenerator } from '../src/game/procedural/PlanetStationGenerator';
import { ShipEquipmentCapabilities } from '../services/stationService';
import { settingsService } from '../services/settingsService';

interface SystemViewProps {
  currentSystem: StarSystem;
  ship: Ship;
  onReturnToGalaxy: () => void;
  onDock: () => void;
  onManualDock: () => void;
  canDock: boolean;
  npcs: NpcEntity[];
  celestials: CelestialEntity[];
  salvage: Salvage[];
  target: Target;
  onFire: () => void;
  onFireLaser: () => void;
  onRightClickMissile: () => void;
  onTargetNext: () => void;
  onScoop: (salvageId: string) => void;
  projectiles: Projectile[];
  visualEffects: VisualEffect[];
  shipBody: CANNON.Body | null;
  pressedKeys: Set<string>;
  scoopableSalvage: Salvage | null;
  cameraDirectionRef: React.MutableRefObject<THREE.Vector3>;
  missileStatus: 'unarmed' | 'armed' | 'locked';
  energyPips: { sys: number; eng: number; wep: number };
  activeMission?: import('../types').Mission | null;
  isFuelScooping?: boolean;
  hasDockingComputer?: boolean;
  equipmentCaps: ShipEquipmentCapabilities;
  isCloaked: boolean;
  isEcmActive: boolean;
  hasIncomingMissile: boolean;
  onActivateEcm: () => void;
  onActivateEnergyBomb: () => void;
  onActivateRetroRockets: () => void;
  onToggleCloak: () => void;
  onActivateEscapeCapsule: () => void;
  onJettisonCargo: (commodityName: string) => void;
  latestNotice?: { title: string; detail: string; kind: string } | null;
  flightMode: FlightControlMode;
  cameraMode: 'COCKPIT' | 'CHASE';
  onToggleFlightMode: () => void;
  onToggleCameraMode: () => void;
}

/**
 * Computes the exact screen-space clockwise angle (in [-PI/2, PI/2]) of the
 * station's rotating rectangular docking slot relative to the player's current
 * 3D cockpit horizon. Works accurately from any 3D approach angle or roll.
 */
export function computeSlotRollMismatch(body: CANNON.Body, stationRollRad: number): number {
  const slotWorld = new CANNON.Vec3(Math.cos(stationRollRad), Math.sin(stationRollRad), 0);
  const shipRight = body.quaternion.vmult(new CANNON.Vec3(1, 0, 0));
  const shipUp = body.quaternion.vmult(new CANNON.Vec3(0, 1, 0));

  const rx = slotWorld.dot(shipRight);
  const ry = slotWorld.dot(shipUp);

  // Canvas Y points downward, so clockwise screen tilt of the slot is atan2(-ry, rx)
  let angle = Math.atan2(-ry, rx) % Math.PI;
  if (angle > Math.PI / 2) angle -= Math.PI;
  if (angle < -Math.PI / 2) angle += Math.PI;
  return angle;
}

/**
 * Builds subtle rectangular holographic approach beacons extending along -Z
 * (between the planet and the station) matching the 3:1 horizontal docking slot.
 */
function createDockingGuideCorridor(stationRadius: number, dockMouthDist?: number): THREE.Group {
  const guideGroup = new THREE.Group();
  const baseW = stationRadius * 0.36;
  const baseH = stationRadius * 0.12;
  const mouth = dockMouthDist ?? stationRadius * 0.725;
  const distances = [-mouth - 22, -mouth - 85, -mouth - 160];

  distances.forEach((zDist, idx) => {
    const scale = 1 + idx * 0.18;
    const hw = (baseW * scale) / 2;
    const hh = (baseH * scale) / 2;
    const pts = [
      new THREE.Vector3(-hw, -hh, zDist),
      new THREE.Vector3(hw, -hh, zDist),
      new THREE.Vector3(hw, hh, zDist),
      new THREE.Vector3(-hw, hh, zDist),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: idx === 0 ? 0xf59e0b : 0x38bdf8,
      transparent: true,
      opacity: idx === 0 ? 0.78 : idx === 1 ? 0.45 : 0.26,
    });
    guideGroup.add(new THREE.LineLoop(geo, mat));
  });

  return guideGroup;
}

/**
 * Picks a procedural planet albedo color derived from the StarSystem economy & id.
 */
function getPlanetPalette(system: StarSystem): { surface: number; atmo: number } {
  const eco = (system.economy || '').toLowerCase();
  if (eco.includes('agri')) return { surface: 0x2c6e91, atmo: 0x67e8f9 };
  if (eco.includes('ind')) return { surface: 0x7c5a46, atmo: 0xfdba74 };
  if (eco.includes('tech')) return { surface: 0x33539e, atmo: 0x60a5fa };
  if (eco.includes('poor')) return { surface: 0x6b5c52, atmo: 0xcbd5e1 };
  return { surface: 0x3664a8, atmo: 0x38bdf8 };
}

const SystemView: React.FC<SystemViewProps> = (props) => {
  const {
    onReturnToGalaxy,
    onDock,
    onFire,
    onFireLaser,
    onRightClickMissile,
    onTargetNext,
    onScoop,
    canDock,
    scoopableSalvage,
    missileStatus,
    equipmentCaps,
    isCloaked,
    isEcmActive,
    hasIncomingMissile,
    onActivateEcm,
    onActivateEnergyBomb,
    onActivateRetroRockets,
    onToggleCloak,
    onActivateEscapeCapsule,
    onJettisonCargo,
    flightMode,
    cameraMode,
    onToggleFlightMode,
    onToggleCameraMode,
  } = props;

  const viewportRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);

  // Scene & Mesh References
  const sceneRef = useRef<THREE.Scene | null>(null);
  const playerMeshRef = useRef<THREE.Group | null>(null);
  const playerShipTypeRef = useRef<string>(props.ship.type);
  const npcMeshes = useRef(new Map<string, THREE.Group>());
  const celestialMeshes = useRef(new Map<string, THREE.Group>());
  const projectileMeshes = useRef(new Map<string, THREE.Object3D>());
  const salvageMeshes = useRef(new Map<string, THREE.Group>());
  const effectMeshes = useRef(new Map<string, THREE.Mesh>());

  // Shared real-time station roll angle (radians) synced between 3D mesh & HUD alignment guide
  const stationRollRef = useRef<number>(0);
  const isLeftMouseDownRef = useRef<boolean>(false);
  const manualDockTriggeredRef = useRef<boolean>(false);
  const cameraShakeRef = useRef<number>(0);

  const [camera, setCamera] = useState<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  const [damageEffect, setDamageEffect] = useState<'hull' | 'shield' | null>(null);
  const [swapInLanding, setSwapInLanding] = useState<boolean>(
    () => settingsService.getSettings().swapRollStrafeInLanding
  );
  const prevShipState = useRef(props.ship);

  useEffect(() => {
    return settingsService.subscribe(() => {
      setSwapInLanding(settingsService.getSettings().swapRollStrafeInLanding);
    });
  }, []);

  const propsRef = useRef(props);
  useEffect(() => {
    propsRef.current = props;
  }, [props]);

  // Reset manual dock guard whenever shipBody reinitializes
  useEffect(() => {
    manualDockTriggeredRef.current = false;
  }, [props.shipBody]);

  // Trigger hit flash & subtle cockpit camera shake on incoming damage
  useEffect(() => {
    const { ship } = propsRef.current;
    const hullDamageTaken = prevShipState.current.hull > ship.hull;
    const shieldDamageTaken = prevShipState.current.shields > ship.shields;

    if (hullDamageTaken) {
      setDamageEffect('hull');
      cameraShakeRef.current = 1.0;
    } else if (shieldDamageTaken) {
      setDamageEffect('shield');
      cameraShakeRef.current = 0.55;
    }

    prevShipState.current = ship;
  }, [props.ship.hull, props.ship.shields]);

  useEffect(() => {
    if (damageEffect) {
      const timer = setTimeout(() => setDamageEffect(null), 400);
      return () => clearTimeout(timer);
    }
  }, [damageEffect]);

  // Non-passive wheel listener for smooth scroll-wheel throttle adjustment (no middle-click needed!)
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const step = propsRef.current.flightMode === 'LANDING' ? 0.04 : 0.08;
      playerController3D.adjustThrottle(e.deltaY < 0 ? step : -step);
    };

    vp.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      vp.removeEventListener('wheel', handleWheel);
    };
  }, []);

  // Release continuous left-mouse fire if pointer released outside viewport
  useEffect(() => {
    const handleGlobalMouseUp = () => {
      isLeftMouseDownRef.current = false;
    };
    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
  }, []);

  // Main Three.js 3D Space Scene Setup & Animation Loop
  useEffect(() => {
    const { shipBody } = props;
    if (!mountRef.current || !shipBody) return;

    const currentMount = mountRef.current;
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const initW = Math.max(currentMount.clientWidth, 1);
    const initH = Math.max(currentMount.clientHeight, 1);
    const newCamera = new THREE.PerspectiveCamera(64, initW / initH, 0.5, 48000);
    setCamera(newCamera);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setClearColor(0x030612, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const glRenderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software|ANGLE.*Microsoft Basic/i.test(glRenderer);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH);
    currentMount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // PMREM IBL for crisp metallic facets on all Oolite vessels & stations
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Solar Directional Light matching sun-1 direction + cool cosmic bounce
    const hemiLight = new THREE.HemisphereLight(0xbbe4ff, 0x111a30, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.6);
    sunLight.position.set(8500, 2400, -11000);
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rimLight.position.set(-4500, -1200, 6000);
    scene.add(rimLight);

    // --- 360° Spherical Starfield Dome (follows camera position so parallax stays infinite) ---
    const starCount = 3200;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color(0xe2f2ff),
      new THREE.Color(0xc7e2ff),
      new THREE.Color(0xfff4d6),
      new THREE.Color(0x9ec5ff),
      new THREE.Color(0xffd9b3),
    ];

    for (let i = 0; i < starCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2.0 * Math.PI;
      const phi = Math.acos(2.0 * v - 1.0);
      const r = 19000 + Math.random() * 5000;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = palette[i % palette.length];
      const brightness = 0.55 + Math.random() * 0.45;
      starColors[i * 3] = c.r * brightness;
      starColors[i * 3 + 1] = c.g * brightness;
      starColors[i * 3 + 2] = c.b * brightness;
    }

    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeometry.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMaterial = new THREE.PointsMaterial({
      size: 26,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const starField = new THREE.Points(starGeometry, starMaterial);
    scene.add(starField);

    // --- Local Space Dust Motes (wraps seamlessly in a 320m cube around ship for 3D motion feel) ---
    const dustCount = 420;
    const dustBox = 320;
    const dustHalf = dustBox / 2;
    const dustBaseOffsets = new Float32Array(dustCount * 3);
    const dustLivePositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustBaseOffsets[i * 3] = Math.random() * dustBox;
      dustBaseOffsets[i * 3 + 1] = Math.random() * dustBox;
      dustBaseOffsets[i * 3 + 2] = Math.random() * dustBox;
    }
    const dustGeometry = new THREE.BufferGeometry();
    dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustLivePositions, 3));
    const dustMaterial = new THREE.PointsMaterial({
      color: 0x94d2ff,
      size: 1.35,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const dustField = new THREE.Points(dustGeometry, dustMaterial);
    dustField.frustumCulled = false;
    scene.add(dustField);

    // --- Player Ship 3D Model (visible in CHASE mode, hidden in COCKPIT mode) ---
    const spawnPlayerMesh = (shipType: string) => {
      if (playerMeshRef.current) {
        scene.remove(playerMeshRef.current);
        disposeObject3D(playerMeshRef.current);
      }
      const { group: playerGroup, thruster: playerThruster } = createShipMesh(shipType, 0x22d3ee, {
        normalized: false,
        thrustersActive: false,
      });
      playerGroup.userData.thruster = playerThruster;
      scene.add(playerGroup);
      playerMeshRef.current = playerGroup;
      playerShipTypeRef.current = shipType;
    };
    spawnPlayerMesh(props.ship.type);

    // Smooth camera tracking state
    const chaseCamPos = new THREE.Vector3(shipBody.position.x, shipBody.position.y + 12, shipBody.position.z + 38);
    const chaseCamQuat = new THREE.Quaternion(
      shipBody.quaternion.x,
      shipBody.quaternion.y,
      shipBody.quaternion.z,
      shipBody.quaternion.w
    );
    const tmpPos = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpOffset = new THREE.Vector3();
    const tmpLookDir = new THREE.Vector3();
    const tmpRollQuat = new THREE.Quaternion();
    const zAxis = new THREE.Vector3(0, 0, 1);

    // ResizeObserver for crisp responsive PerspectiveCamera aspect
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width <= 0 || height <= 0) return;
        newCamera.aspect = width / height;
        newCamera.updateProjectionMatrix();
        renderer.setSize(width, height);
      }
    });
    resizeObserver.observe(currentMount);

    // --- Animation Loop ---
    let disposed = false;
    let animationFrameId = 0;
    let softwareTimerId: ReturnType<typeof setTimeout> | null = null;
    let lastFrameTime = performance.now();

    const animate = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
      lastFrameTime = now;

      const {
        npcs,
        celestials,
        projectiles,
        salvage,
        visualEffects,
        ship: currentShip,
        currentSystem,
        shipBody: currentShipBody,
        cameraMode: activeCameraMode,
        isCloaked: activeCloaked,
        cameraDirectionRef,
        onFireLaser: fireLaserFn,
        onManualDock: manualDockFn,
      } = propsRef.current;

      // Continuous left-mouse fire when held inside viewport
      if (isLeftMouseDownRef.current) {
        fireLaserFn();
      }

      // Rebuild player ship mesh if player changed ship hull
      if (playerShipTypeRef.current !== currentShip.type) {
        spawnPlayerMesh(currentShip.type);
      }

      // 1. Sync Player Ship, Camera Rig (COCKPIT vs CHASE), Starfield & Space Dust
      if (currentShipBody && playerMeshRef.current) {
        tmpPos.set(currentShipBody.position.x, currentShipBody.position.y, currentShipBody.position.z);
        tmpQuat.set(
          currentShipBody.quaternion.x,
          currentShipBody.quaternion.y,
          currentShipBody.quaternion.z,
          currentShipBody.quaternion.w
        );

        playerMeshRef.current.position.copy(tmpPos);
        playerMeshRef.current.quaternion.copy(tmpQuat);
        if (activeCameraMode === 'CHASE') {
          tmpRollQuat.setFromAxisAngle(zAxis, playerController3D.visualRoll);
          playerMeshRef.current.quaternion.multiply(tmpRollQuat);
        }
        playerMeshRef.current.visible = activeCameraMode === 'CHASE';

        // Cloaking Device translucent shimmer on player Chase hull
        if (playerMeshRef.current.userData.cloakedApplied !== activeCloaked) {
          playerMeshRef.current.userData.cloakedApplied = activeCloaked;
          const thrusterGroup = playerMeshRef.current.userData.thruster as THREE.Group | null;
          playerMeshRef.current.traverse((obj) => {
            if (thrusterGroup && (obj === thrusterGroup || obj.parent === thrusterGroup)) return;
            if ((obj as THREE.Mesh).isMesh) {
              const m = (obj as THREE.Mesh).material;
              const mats = Array.isArray(m) ? m : [m];
              mats.forEach((mat) => {
                if (mat) {
                  mat.transparent = activeCloaked;
                  mat.opacity = activeCloaked ? 0.24 : 1.0;
                  mat.needsUpdate = true;
                }
              });
            }
          });
        }

        const thruster = playerMeshRef.current.userData.thruster as THREE.Group | null;
        if (thruster) {
          const throttle = playerController3D.getThrottle();
          const isThrusting = throttle > 0.04;
          thruster.visible = isThrusting && activeCameraMode === 'CHASE' && !activeCloaked;
          if (thruster.visible) {
            const flicker = (0.72 + throttle * 0.55) + Math.sin(now * 0.045) * 0.14;
            thruster.scale.set(1, 1, flicker);
          }
        }

        // Velocity-driven subtle FOV feel
        const speed = currentShipBody.velocity.length();
        const targetFov = THREE.MathUtils.clamp(64 + (speed / 350) * 9, 64, 74);
        if (Math.abs(newCamera.fov - targetFov) > 0.05) {
          newCamera.fov = THREE.MathUtils.lerp(newCamera.fov, targetFov, 0.08);
          newCamera.updateProjectionMatrix();
        }

        // Camera Shake decay
        let shakeX = 0;
        let shakeY = 0;
        if (cameraShakeRef.current > 0.01) {
          const amp = cameraShakeRef.current * 1.1;
          shakeX = (Math.random() - 0.5) * amp;
          shakeY = (Math.random() - 0.5) * amp;
          cameraShakeRef.current = Math.max(0, cameraShakeRef.current - dt * 3.2);
        }

        if (activeCameraMode === 'COCKPIT') {
          tmpOffset.set(shakeX, 1.8 + shakeY, -3.5).applyQuaternion(tmpQuat);
          newCamera.position.copy(tmpPos).add(tmpOffset);
          newCamera.quaternion.copy(tmpQuat);
          // Keep chase cam primed behind ship for seamless V toggle
          tmpOffset.set(0, 12, 38).applyQuaternion(tmpQuat);
          chaseCamPos.copy(tmpPos).add(tmpOffset);
          chaseCamQuat.copy(tmpQuat);
        } else {
          tmpOffset.set(shakeX * 2, 11.5 + shakeY * 2, 36).applyQuaternion(tmpQuat);
          const desiredCamPos = tmpPos.clone().add(tmpOffset);
          const posAlpha = 1 - Math.exp(-dt * 11);
          const rotAlpha = 1 - Math.exp(-dt * 9);
          chaseCamPos.lerp(desiredCamPos, posAlpha);
          chaseCamQuat.slerp(tmpQuat, rotAlpha);
          newCamera.position.copy(chaseCamPos);
          newCamera.quaternion.copy(chaseCamQuat);
        }

        // Keep shared forward direction updated
        tmpLookDir.set(0, 0, -1).applyQuaternion(newCamera.quaternion);
        cameraDirectionRef.current.copy(tmpLookDir);

        // Anchor infinite starfield dome to camera
        starField.position.copy(newCamera.position);

        // Update local wrapping space dust cube around ship
        const posAttr = dustGeometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const px = tmpPos.x;
        const py = tmpPos.y;
        const pz = tmpPos.z;
        for (let i = 0; i < dustCount; i++) {
          const i3 = i * 3;
          let dx = (dustBaseOffsets[i3] - px) % dustBox;
          let dy = (dustBaseOffsets[i3 + 1] - py) % dustBox;
          let dz = (dustBaseOffsets[i3 + 2] - pz) % dustBox;
          if (dx < -dustHalf) dx += dustBox;
          if (dx > dustHalf) dx -= dustBox;
          if (dy < -dustHalf) dy += dustBox;
          if (dy > dustHalf) dy -= dustBox;
          if (dz < -dustHalf) dz += dustBox;
          if (dz > dustHalf) dz -= dustBox;
          arr[i3] = px + dx;
          arr[i3 + 1] = py + dy;
          arr[i3 + 2] = pz + dz;
        }
        posAttr.needsUpdate = true;
      }

      // 2. Sync NPCs in full 3D
      const activeNpcIds = new Set<string>();
      npcs.forEach((npc) => {
        activeNpcIds.add(npc.data.id);
        let meshGroup = npcMeshes.current.get(npc.data.id);

        if (!meshGroup) {
          const isAsteroid = npc.data.type === 'Asteroid';
          const color = isAsteroid
            ? 0x94a3b8
            : npc.data.isHostile
            ? 0xf43f5e
            : npc.data.type === 'Police'
            ? 0x3b82f6
            : 0x34d399;
          const { group, thruster } = createShipMesh(npc.data.shipType, color, {
            normalized: false,
            thrustersActive: !isAsteroid,
          });
          group.userData.thruster = thruster;
          scene.add(group);
          npcMeshes.current.set(npc.data.id, group);
          meshGroup = group;
        }

        meshGroup.position.set(npc.body.position.x, npc.body.position.y, npc.body.position.z);
        meshGroup.quaternion.set(
          npc.body.quaternion.x,
          npc.body.quaternion.y,
          npc.body.quaternion.z,
          npc.body.quaternion.w
        );

        const npcThruster = meshGroup.userData.thruster as THREE.Group | null;
        if (npcThruster) {
          const speedSq = npc.body.velocity.lengthSquared();
          npcThruster.visible = speedSq > 16;
        }
      });

      npcMeshes.current.forEach((mesh, id) => {
        if (!activeNpcIds.has(id)) {
          scene.remove(mesh);
          disposeObject3D(mesh);
          npcMeshes.current.delete(id);
        }
      });

      // 3. Sync Celestials (Rotating Coriolis/Dodec/Icosaeder Station + Sunlit Planet + Star)
      stationRollRef.current = (stationRollRef.current + dt * STATION_ROLL_RAD_PER_SEC) % (Math.PI * 2);

      const activeCelestialIds = new Set<string>();
      const stationTypeName = planetStationGenerator.getSystemProfile(currentSystem).primaryStation.type;
      const planetPalette = getPlanetPalette(currentSystem);

      celestials.forEach((cel) => {
        activeCelestialIds.add(cel.data.id);
        let mesh = celestialMeshes.current.get(cel.data.id);

        if (!mesh) {
          const group = new THREE.Group();

          if (cel.data.type === 'Station') {
            // Raw Oolite station models have their docking hole on +Z with its long axis along Y.
            // Rotate Z by +90° (long axis horizontal) and Y by 180° so the sealed docking tunnel
            // faces -Z directly toward the planet (classic Elite / Alite planet-facing slot!).
            const stationInner = createStationMesh(stationTypeName, cel.data.radius);
            stationInner.rotation.set(0, Math.PI, Math.PI / 2);
            group.add(stationInner);

            const dockMouthDist = stationInner.userData.dockMouthDist ?? cel.data.radius * 0.725;
            group.userData.dockMouthDist = dockMouthDist;

            // Rotating holographic rectangular approach corridor on -Z (between planet and station)
            group.add(createDockingGuideCorridor(cel.data.radius, dockMouthDist));
          } else if (cel.data.type === 'Planet') {
            const planetBody = new THREE.Mesh(
              new THREE.SphereGeometry(cel.data.radius, 48, 36),
              new THREE.MeshStandardMaterial({
                color: planetPalette.surface,
                roughness: 0.82,
                metalness: 0.08,
              })
            );
            group.add(planetBody);

            // Translucent atmospheric rim halo
            const atmoShell = new THREE.Mesh(
              new THREE.SphereGeometry(cel.data.radius * 1.045, 36, 28),
              new THREE.MeshBasicMaterial({
                color: planetPalette.atmo,
                transparent: true,
                opacity: 0.16,
                side: THREE.BackSide,
                depthWrite: false,
              })
            );
            group.add(atmoShell);
          } else {
            // Star with glowing inner + outer corona shells
            const core = new THREE.Mesh(
              new THREE.SphereGeometry(cel.data.radius, 32, 24),
              new THREE.MeshBasicMaterial({ color: 0xfff3cc })
            );
            group.add(core);

            const coronaInner = new THREE.Mesh(
              new THREE.SphereGeometry(cel.data.radius * 1.18, 24, 20),
              new THREE.MeshBasicMaterial({
                color: 0xffb347,
                transparent: true,
                opacity: 0.24,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              })
            );
            group.add(coronaInner);

            const coronaOuter = new THREE.Mesh(
              new THREE.SphereGeometry(cel.data.radius * 1.45, 24, 20),
              new THREE.MeshBasicMaterial({
                color: 0xff7b29,
                transparent: true,
                opacity: 0.11,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              })
            );
            group.add(coronaOuter);
          }

          scene.add(group);
          celestialMeshes.current.set(cel.data.id, group);
          mesh = group;
        }

        mesh.position.set(cel.data.position.x, cel.data.position.y, cel.data.position.z);

        if (cel.data.type === 'Station') {
          // Pure docking-axis spin matching authentic Elite / Alite docking slot rotation
          mesh.rotation.set(0, 0, stationRollRef.current);

          // Nostalgic manual fly-in docking from the planet-facing corridor (-Z side):
          // Require the spacecraft to glide past the glowing entrance mouth and into the
          // docking bay cavity by at least its full hull length before engaging airlock capture.
          if (currentShipBody && !manualDockTriggeredRef.current) {
            const dx = currentShipBody.position.x - cel.data.position.x;
            const dy = currentShipBody.position.y - cel.data.position.y;
            const dz = currentShipBody.position.z - cel.data.position.z;
            const lateralDist = Math.hypot(dx, dy);
            const dockMouthDist: number = mesh.userData.dockMouthDist ?? cel.data.radius * 0.725;
            const shipLength = getModelCatalogEntry(currentShip.type).flightScale;
            const requiredEntryZ = -dockMouthDist + Math.max(shipLength, 18);

            if (dz >= requiredEntryZ && dz < -5 && lateralDist < 24) {
              const shipForward = currentShipBody.quaternion.vmult(new CANNON.Vec3(0, 0, -1));
              const speed = currentShipBody.velocity.length();
              const rollMismatch = Math.abs(
                computeSlotRollMismatch(currentShipBody, stationRollRef.current)
              );

              if (shipForward.z > 0.72 && speed < 110 && rollMismatch < 0.42) {
                manualDockTriggeredRef.current = true;
                manualDockFn();
              }
            }
          }
        } else if (cel.data.type === 'Planet') {
          mesh.rotation.y += dt * 0.015;
        }
      });

      celestialMeshes.current.forEach((mesh, id) => {
        if (!activeCelestialIds.has(id)) {
          scene.remove(mesh);
          disposeObject3D(mesh);
          celestialMeshes.current.delete(id);
        }
      });

      // 4. Sync Projectiles in full 3D (Laser bolts + Oolite homing missiles)
      const activeProjIds = new Set<string>();
      projectiles.forEach((p) => {
        activeProjIds.add(p.id);
        let mesh = projectileMeshes.current.get(p.id);

        if (!mesh) {
          if (p.type === 'missile') {
            mesh = createMissileMesh(10);
          } else {
            const boltColor = p.color ?? (p.ownerId.startsWith('player') ? 0x38f9ff : 0xff5533);
            const geo = new THREE.BoxGeometry(1.1, 1.1, 18);
            const mat = new THREE.MeshBasicMaterial({ color: boltColor });
            mesh = new THREE.Mesh(geo, mat);
          }
          scene.add(mesh);
          projectileMeshes.current.set(p.id, mesh);
        }

        mesh.position.set(p.position.x, p.position.y, p.position.z);

        const velLenSq = p.velocity.x * p.velocity.x + p.velocity.y * p.velocity.y + p.velocity.z * p.velocity.z;
        if (velLenSq > 0.01) {
          if (p.type === 'missile') {
            mesh.lookAt(
              mesh.position.x - p.velocity.x,
              mesh.position.y - p.velocity.y,
              mesh.position.z - p.velocity.z
            );
          } else {
            mesh.lookAt(
              mesh.position.x + p.velocity.x,
              mesh.position.y + p.velocity.y,
              mesh.position.z + p.velocity.z
            );
          }
        }
      });

      projectileMeshes.current.forEach((mesh, id) => {
        if (!activeProjIds.has(id)) {
          scene.remove(mesh);
          disposeObject3D(mesh);
          projectileMeshes.current.delete(id);
        }
      });

      // 5. Sync 3D Salvage Canisters
      const activeSalvageIds = new Set<string>();
      salvage.forEach((s) => {
        activeSalvageIds.add(s.id);
        let mesh = salvageMeshes.current.get(s.id);

        if (!mesh) {
          mesh = createSalvageMesh(9);
          scene.add(mesh);
          salvageMeshes.current.set(s.id, mesh);
        }

        mesh.position.set(s.position.x, s.position.y, s.position.z);
        mesh.rotation.x += dt * 0.9;
        mesh.rotation.y += dt * 1.1;
      });

      salvageMeshes.current.forEach((mesh, id) => {
        if (!activeSalvageIds.has(id)) {
          scene.remove(mesh);
          disposeObject3D(mesh);
          salvageMeshes.current.delete(id);
        }
      });

      // 6. Sync 3D Visual Effects (Explosions, Shield Hits, Energy Bomb & E.C.M. Waves)
      const activeEffectIds = new Set<string>();
      visualEffects.forEach((fx) => {
        activeEffectIds.add(fx.id);
        let fxMesh = effectMeshes.current.get(fx.id);

        if (!fxMesh) {
          const isWave = fx.type === 'energy_bomb' || fx.type === 'ecm_pulse';
          const geo = new THREE.SphereGeometry(1, isWave ? 20 : 14, isWave ? 14 : 10);
          const color =
            fx.type === 'energy_bomb'
              ? 0xfef08a
              : fx.type === 'ecm_pulse'
              ? 0x22d3ee
              : fx.type === 'explosion'
              ? 0xff7a2f
              : 0x38bdf8;
          const mat = new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: isWave ? 0.72 : 0.85,
            wireframe: isWave,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          fxMesh = new THREE.Mesh(geo, mat);
          scene.add(fxMesh);
          effectMeshes.current.set(fx.id, fxMesh);
        }

        const progress = THREE.MathUtils.clamp(1 - fx.remainingLife / Math.max(1, fx.maxLife), 0, 1);
        const radius = Math.max(2, fx.maxSize * (0.2 + progress * 0.9));
        fxMesh.position.set(fx.position.x, fx.position.y, fx.position.z);
        fxMesh.scale.setScalar(radius);
        const mat = fxMesh.material as THREE.MeshBasicMaterial;
        const baseOpacity =
          fx.type === 'energy_bomb'
            ? 0.95
            : fx.type === 'ecm_pulse'
            ? 0.75
            : fx.type === 'explosion'
            ? 0.9
            : 0.65;
        mat.opacity = Math.max(0, (1 - progress) * baseOpacity);
      });

      effectMeshes.current.forEach((mesh, id) => {
        if (!activeEffectIds.has(id)) {
          scene.remove(mesh);
          mesh.geometry.dispose();
          (mesh.material as THREE.Material).dispose();
          effectMeshes.current.delete(id);
        }
      });

      renderer.render(scene, newCamera);

      if (isSoftwareGl) {
        softwareTimerId = setTimeout(animate, 32);
      } else {
        animationFrameId = requestAnimationFrame(animate);
      }
    };
    animate();

    return () => {
      disposed = true;
      resizeObserver.disconnect();
      cancelAnimationFrame(animationFrameId);
      if (softwareTimerId !== null) clearTimeout(softwareTimerId);

      if (playerMeshRef.current) {
        scene.remove(playerMeshRef.current);
        disposeObject3D(playerMeshRef.current);
        playerMeshRef.current = null;
      }

      npcMeshes.current.forEach((m) => {
        scene.remove(m);
        disposeObject3D(m);
      });
      npcMeshes.current.clear();

      celestialMeshes.current.forEach((m) => {
        scene.remove(m);
        disposeObject3D(m);
      });
      celestialMeshes.current.clear();

      projectileMeshes.current.forEach((m) => {
        scene.remove(m);
        disposeObject3D(m);
      });
      projectileMeshes.current.clear();

      salvageMeshes.current.forEach((m) => {
        scene.remove(m);
        disposeObject3D(m);
      });
      salvageMeshes.current.clear();

      effectMeshes.current.forEach((m) => {
        scene.remove(m);
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      });
      effectMeshes.current.clear();

      starGeometry.dispose();
      starMaterial.dispose();
      dustGeometry.dispose();
      dustMaterial.dispose();
      envTarget.dispose();

      if (currentMount && renderer.domElement.parentNode === currentMount) {
        currentMount.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [props.shipBody]);

  // Pointer Virtual Joystick + Left/Right Click handlers on the 3D Viewport
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    playerController3D.setPointerNormalized(nx, ny);
  };

  const handlePointerLeave = () => {
    playerController3D.clearPointer();
    isLeftMouseDownRef.current = false;
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    // Ignore clicks on overlay buttons inside the viewport
    if ((e.target as HTMLElement)?.closest('button')) return;

    if (e.button === 0) {
      isLeftMouseDownRef.current = true;
      onFireLaser();
    } else if (e.button === 2) {
      e.preventDefault();
      onRightClickMissile();
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button === 0) {
      isLeftMouseDownRef.current = false;
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const { ship } = props;
  const isCritical = ship.hull / ship.maxHull < 0.25;
  const canScoop = !!scoopableSalvage;

  const fireEnergyCost = useMemo(() => {
    return ship.slots
      .filter((s) => s.type === 'Hardpoint' && s.equippedItem?.category === 'Weapon')
      .reduce((acc, s) => acc + (s.equippedItem?.powerDraw || 0), 0);
  }, [ship.slots]);

  return (
    <div className="flex w-full h-full bg-black overflow-hidden select-none">
      {/* Main 3D Viewport Area */}
      <div
        ref={viewportRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onContextMenu={handleContextMenu}
        className={`relative flex-grow h-full bg-black overflow-hidden ${
          damageEffect === 'hull' ? 'animate-hull-damage' : ''
        } ${damageEffect === 'shield' ? 'animate-shield-damage' : ''} ${
          isCritical ? 'critical-vignette' : ''
        }`}
      >
        {/* 3D Render Canvas */}
        <div ref={mountRef} className="absolute inset-0 w-full h-full" />

        {/* 3D Tactical HUD Overlay */}
        <SystemViewHUD
          {...props}
          camera={camera}
          stationRollRef={stationRollRef}
          flightMode={flightMode}
          cameraMode={cameraMode}
          onToggleFlightMode={onToggleFlightMode}
          onToggleCameraMode={onToggleCameraMode}
        />

        {/* Top-Left Flight Quick Buttons */}
        <div className="absolute top-4 left-4 z-20 pointer-events-auto flex flex-col gap-2">
          <button
            onClick={onReturnToGalaxy}
            className="bg-orange-600 hover:bg-orange-500 text-white font-bold py-1.5 px-3.5 rounded transition duration-200 border border-orange-400 shadow-[0_0_10px_rgba(234,88,12,0.5)] text-xs font-orbitron"
          >
            Galaxy Map
          </button>
          <div className="flex gap-1.5">
            <button
              onClick={onToggleFlightMode}
              title="Toggle Combat vs Precision Landing Mode (Tab)"
              className={`px-2.5 py-1 rounded text-[11px] font-orbitron font-bold border transition ${
                flightMode === 'LANDING'
                  ? 'bg-emerald-600/90 border-emerald-300 text-white shadow-[0_0_10px_rgba(16,185,129,0.5)]'
                  : 'bg-slate-900/90 border-cyan-500/60 text-cyan-200 hover:bg-slate-800'
              }`}
            >
              {flightMode === 'LANDING' ? 'LANDING [Tab]' : 'COMBAT [Tab]'}
            </button>
            <button
              onClick={onToggleCameraMode}
              title="Toggle Cockpit / Chase Camera (V)"
              className="px-2.5 py-1 rounded text-[11px] font-orbitron font-bold border bg-slate-900/90 border-slate-600 text-slate-200 hover:bg-slate-800 transition"
            >
              {cameraMode === 'COCKPIT' ? 'COCKPIT [V]' : 'CHASE [V]'}
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated Right Tactical Sidebar */}
      <aside className="w-[350px] flex-none h-full bg-slate-900 border-l border-cyan-900/30 p-4 overflow-y-auto custom-scrollbar flex flex-col gap-2 z-20 shadow-[-5px_0_15px_rgba(0,0,0,0.5)]">
        <ShipStatusPanel ship={ship} activeMission={props.activeMission} />
        <TargetInfoPanel target={props.target} shipBody={props.shipBody} />

        <div className="bg-slate-800/50 p-4 rounded-lg border border-slate-700 space-y-2">
          <div className="flex items-center justify-between border-b border-orange-300/30 pb-2">
            <h3 className="font-orbitron text-sm text-orange-300">3D FLIGHT CONTROLS</h3>
            <span
              className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                flightMode === 'LANDING'
                  ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                  : 'bg-cyan-950/90 border-cyan-400 text-cyan-200'
              }`}
            >
              {flightMode}
            </span>
          </div>
          <div className="text-[11px] text-slate-300 font-mono space-y-1">
            <p>
              <b className="text-cyan-300">Mouse:</b> Pitch &amp; Steer (Virtual Stick)
            </p>
            <p>
              <b className="text-cyan-300">
                {flightMode === 'LANDING' && swapInLanding ? 'Q / E:' : 'A / D:'}
              </b>{' '}
              Roll (Match Slot) •{' '}
              <b className="text-emerald-300">
                {flightMode === 'LANDING' && swapInLanding ? 'A / D:' : 'Q / E:'}
              </b>{' '}
              Strafe
            </p>
            <p>
              <b className="text-cyan-300">W/S or Wheel:</b> Throttle • <b className="text-cyan-300">X:</b> Stop
            </p>
            <p>
              <b className="text-cyan-300">R / F:</b> Vertical Thrusters
            </p>
            <p>
              <b className="text-cyan-300">L-Click / Space:</b> Lasers • <b className="text-orange-300">R-Click:</b> Missile
            </p>
            <p>
              <b className="text-emerald-300">Tab:</b> Combat/Landing{swapInLanding ? ' (Swap A/D↔Q/E)' : ''} •{' '}
              <b className="text-cyan-300">V:</b> Cam • <b className="text-emerald-300">C:</b> Dock
            </p>
            <p>
              <b className="text-cyan-300">T:</b> Target • <b className="text-cyan-300">1/2/3:</b> SYS/ENG/WEP Pips
            </p>
            <p>
              <b className="text-amber-300">G:</b> E.C.M. • <b className="text-amber-300">B:</b> E-Bomb •{' '}
              <b className="text-amber-300">H:</b> Retros • <b className="text-cyan-300">K:</b> Cloak •{' '}
              <b className="text-red-300">J:</b> Eject
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              onClick={onTargetNext}
              className="w-full bg-purple-600 hover:bg-purple-500 text-white font-bold py-1.5 px-2 rounded transition duration-200 border border-purple-400 text-xs"
            >
              Target Next [T]
            </button>
            <button
              onClick={onFire}
              disabled={(ship.energy < fireEnergyCost && missileStatus !== 'locked') || missileStatus === 'armed'}
              className="w-full bg-red-600 hover:bg-red-500 text-white font-bold py-1.5 px-2 rounded transition duration-200 flex items-center justify-center gap-1.5 disabled:bg-gray-700 disabled:cursor-not-allowed border border-red-400 text-xs"
            >
              <FireIcon className="w-3.5 h-3.5" /> {missileStatus === 'locked' ? 'Launch' : 'Fire'}
            </button>
            <button
              onClick={onDock}
              disabled={!canDock}
              className="w-full bg-green-600 hover:bg-green-500 text-white font-bold py-1.5 px-2 rounded transition duration-200 disabled:bg-gray-700 disabled:cursor-not-allowed border border-green-400 text-xs"
            >
              Dock [C]
            </button>
            <button
              onClick={() => scoopableSalvage && onScoop(scoopableSalvage.id)}
              disabled={!canScoop}
              className="w-full bg-yellow-600 hover:bg-yellow-500 text-white font-bold py-1.5 px-2 rounded transition duration-200 disabled:bg-gray-700 disabled:cursor-not-allowed flex items-center justify-center gap-1.5 border border-yellow-400 text-xs"
            >
              <SalvageIcon className="w-3.5 h-3.5" /> Scoop
            </button>
          </div>
        </div>

        {/* Alite Tactical Equipment Deck */}
        {(equipmentCaps.ecmCapable ||
          equipmentCaps.energyBomb ||
          equipmentCaps.retroRocketsCharges > 0 ||
          equipmentCaps.cloakingDevice ||
          equipmentCaps.escapeCapsule ||
          equipmentCaps.ecmJammer ||
          equipmentCaps.hasMiningLaser ||
          equipmentCaps.fuelScoopRate > 0 ||
          equipmentCaps.energyRechargeMultiplier > 1) && (
          <div className="bg-slate-800/50 p-3.5 rounded-lg border border-slate-700 space-y-2">
            <div className="flex items-center justify-between border-b border-cyan-400/20 pb-1.5">
              <h3 className="font-orbitron text-xs text-cyan-300">TACTICAL SYSTEMS</h3>
              <span className="text-[10px] font-mono text-slate-400">
                {equipmentCaps.energyRechargeMultiplier > 1
                  ? `EU ${equipmentCaps.energyRechargeMultiplier.toFixed(1)}x`
                  : 'STD BUS'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {equipmentCaps.ecmCapable && (
                <button
                  onClick={onActivateEcm}
                  className={`py-1.5 px-2 rounded text-[11px] font-orbitron font-bold border transition ${
                    hasIncomingMissile
                      ? 'bg-red-600 hover:bg-red-500 border-red-300 text-white animate-pulse'
                      : isEcmActive
                      ? 'bg-cyan-600 border-cyan-300 text-white'
                      : 'bg-cyan-950/70 hover:bg-cyan-800/80 border-cyan-500/50 text-cyan-200'
                  }`}
                >
                  E.C.M. [G]
                </button>
              )}

              {equipmentCaps.energyBomb && (
                <button
                  onClick={onActivateEnergyBomb}
                  className="py-1.5 px-2 rounded text-[11px] font-orbitron font-bold border bg-amber-700/80 hover:bg-amber-600 border-amber-400 text-amber-50 transition"
                >
                  E-Bomb [B]
                </button>
              )}

              {equipmentCaps.retroRocketsCharges > 0 && (
                <button
                  onClick={onActivateRetroRockets}
                  className="py-1.5 px-2 rounded text-[11px] font-orbitron font-bold border bg-orange-950/80 hover:bg-orange-800/80 border-orange-400/60 text-orange-200 transition"
                >
                  Retros [H] ({equipmentCaps.retroRocketsCharges})
                </button>
              )}

              {equipmentCaps.cloakingDevice && (
                <button
                  onClick={onToggleCloak}
                  className={`py-1.5 px-2 rounded text-[11px] font-orbitron font-bold border transition ${
                    isCloaked
                      ? 'bg-indigo-600 hover:bg-indigo-500 border-cyan-300 text-white'
                      : 'bg-indigo-950/80 hover:bg-indigo-800/80 border-indigo-400/60 text-indigo-200'
                  }`}
                >
                  {isCloaked ? 'Cloak ON [K]' : 'Cloak [K]'}
                </button>
              )}

              {equipmentCaps.escapeCapsule && (
                <button
                  onClick={onActivateEscapeCapsule}
                  className="col-span-2 py-1.5 px-2 rounded text-[11px] font-orbitron font-bold border bg-red-950/80 hover:bg-red-800/90 border-red-500/60 text-red-200 transition"
                >
                  Eject Escape Capsule [J]
                </button>
              )}
            </div>

            {(equipmentCaps.ecmJammer || equipmentCaps.hasMiningLaser || equipmentCaps.fuelScoopRate > 0) && (
              <div className="flex flex-wrap gap-1 pt-0.5 font-mono text-[10px]">
                {equipmentCaps.ecmJammer && (
                  <span className="px-1.5 py-0.5 rounded bg-purple-950/80 border border-purple-400/50 text-purple-200">
                    ECM JAMMER
                  </span>
                )}
                {equipmentCaps.hasMiningLaser && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-400/50 text-emerald-200">
                    MINING LASER
                  </span>
                )}
                {equipmentCaps.fuelScoopRate > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-400/50 text-amber-200">
                    SCOOP ONLINE
                  </span>
                )}
              </div>
            )}

            {equipmentCaps.fuelScoopRate > 0 && ship.cargo.length > 0 && (
              <div className="pt-1.5 border-t border-slate-700/70 space-y-1">
                <p className="text-[10px] font-mono text-slate-400">Fuel Scoop Chute — Jettison 1u:</p>
                <div className="space-y-1 max-h-24 overflow-y-auto pr-0.5">
                  {ship.cargo.map(c => (
                    <div key={c.name} className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono text-slate-300 truncate">
                        {c.name} ({c.quantity})
                      </span>
                      <button
                        onClick={() => onJettisonCargo(c.name)}
                        className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-700 hover:bg-amber-700 text-slate-200 border border-slate-500 transition shrink-0"
                      >
                        Jettison
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};

export default SystemView;
