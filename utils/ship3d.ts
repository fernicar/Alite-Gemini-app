import * as THREE from 'three';
import { modelService } from '../services/modelService';
import { getModelCatalogEntry, resolveStationModelKey } from '../data/shipMapping';
import { DatModelMetrics } from './datParser';

export interface ShipMeshOptions {
  /** If true, keeps the model in normalized [-1, 1] units (ideal for ShipPreview). */
  normalized?: boolean;
  /** Optional explicit world-space max extent override when normalized is false. */
  targetExtent?: number;
  /** Showcase mode uses subtler faction tinting so metallic hull detail shines. */
  showcase?: boolean;
  /** Initial visibility of active exhaust plumes. */
  thrustersActive?: boolean;
}

export interface CreatedShipMesh {
  group: THREE.Group;
  thruster: THREE.Group | null;
  metrics: DatModelMetrics | null;
}

/**
 * Safely disposes all per-instance GPU resources in a Three.js Object3D subtree
 * without disposing shared cached geometries from modelService.
 */
export const disposeObject3D = (root: THREE.Object3D | null | undefined): void => {
  if (!root) return;
  root.traverse(obj => {
    const meshOrLine = obj as THREE.Mesh | THREE.LineSegments;
    if (meshOrLine.geometry && !meshOrLine.userData?.sharedGeometry) {
      meshOrLine.geometry.dispose();
    }
    const mat = meshOrLine.material;
    if (Array.isArray(mat)) {
      mat.forEach(m => m.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
};

const buildThrusterAssembly = (
  thrusterLayout: 'single' | 'twin' | 'quad',
  metrics: DatModelMetrics,
  plumeColor: number
): { housingGroup: THREE.Group; plumeGroup: THREE.Group } => {
  const housingGroup = new THREE.Group();
  const plumeGroup = new THREE.Group();

  const w = Math.max(metrics.width, 0.35);
  const h = Math.max(metrics.height, 0.16);
  const rearZ = metrics.rearZ;

  const offsets: [number, number][] =
    thrusterLayout === 'single'
      ? [[0, 0]]
      : thrusterLayout === 'twin'
      ? [
          [-w * 0.17, 0],
          [w * 0.17, 0],
        ]
      : [
          [-w * 0.22, h * 0.14],
          [w * 0.22, h * 0.14],
          [-w * 0.22, -h * 0.14],
          [w * 0.22, -h * 0.14],
        ];

  const nozzleRadius = Math.min(Math.max(h * 0.24, 0.045), w * 0.12);
  const nozzleDepth = Math.max(nozzleRadius * 1.15, 0.06);

  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x26303d,
    metalness: 0.85,
    roughness: 0.28,
  });

  const innerGlowMat = new THREE.MeshBasicMaterial({
    color: plumeColor,
  });

  const outerPlumeMat = new THREE.MeshBasicMaterial({
    color: plumeColor,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const corePlumeMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  for (const [ox, oy] of offsets) {
    // Nozzle bell facing +Z (stern)
    const bellGeo = new THREE.CylinderGeometry(
      nozzleRadius * 0.82,
      nozzleRadius * 1.05,
      nozzleDepth,
      10,
      1,
      false
    );
    bellGeo.rotateX(Math.PI / 2);
    const bell = new THREE.Mesh(bellGeo, housingMat);
    bell.position.set(ox, oy, rearZ + nozzleDepth * 0.22);
    housingGroup.add(bell);

    // Hot recessed plasma ring inside nozzle
    const coreDiscGeo = new THREE.CircleGeometry(nozzleRadius * 0.76, 10);
    const coreDisc = new THREE.Mesh(coreDiscGeo, innerGlowMat);
    coreDisc.position.set(ox, oy, rearZ + nozzleDepth * 0.73);
    housingGroup.add(coreDisc);

    // Active thruster exhaust plume extending along +Z
    const plumeLen = Math.max(nozzleRadius * 5.2, 0.38);
    const outerGeo = new THREE.ConeGeometry(nozzleRadius * 0.85, plumeLen, 10, 1, true);
    outerGeo.rotateX(Math.PI / 2);
    const outerCone = new THREE.Mesh(outerGeo, outerPlumeMat);
    outerCone.position.set(ox, oy, rearZ + nozzleDepth * 0.65 + plumeLen * 0.5);
    plumeGroup.add(outerCone);

    const innerGeo = new THREE.ConeGeometry(nozzleRadius * 0.44, plumeLen * 0.65, 8, 1, true);
    innerGeo.rotateX(Math.PI / 2);
    const innerCone = new THREE.Mesh(innerGeo, corePlumeMat);
    innerCone.position.set(ox, oy, rearZ + nozzleDepth * 0.65 + plumeLen * 0.32);
    plumeGroup.add(innerCone);
  }

  return { housingGroup, plumeGroup };
};

/**
 * Creates a composite 3D spacecraft, station, or prop mesh directly from the
 * authentic Oolite `.dat.txt` models in `assets/plugins/so.oxp/Models/`.
 */
export const createShipMesh = (
  shipType: string,
  color?: number,
  options: ShipMeshOptions = {}
): CreatedShipMesh => {
  const { normalized = false, targetExtent, showcase = false, thrustersActive = false } = options;

  const entry = getModelCatalogEntry(shipType);
  const geometry = modelService.getNormalizedGeometry(shipType);
  const metrics = (geometry.userData.metrics as DatModelMetrics | undefined) ?? null;

  const group = new THREE.Group();
  group.name = `model_${entry.key}`;

  // Blend metallic base alloy with accent color so ships keep crisp industrial tone
  const accentHex = color ?? entry.accentColor;
  const hullColor = new THREE.Color(entry.hullColor);
  const accentColor = new THREE.Color(accentHex);

  const tintBlend = entry.category === 'station' ? 0.12 : showcase ? 0.2 : 0.42;
  hullColor.lerp(accentColor, tintBlend);

  const hullMaterial = new THREE.MeshStandardMaterial({
    color: hullColor,
    vertexColors: true,
    flatShading: true,
    metalness: entry.category === 'station' ? 0.68 : 0.62,
    roughness: entry.category === 'station' ? 0.36 : 0.34,
    emissive: accentColor.clone().multiplyScalar(showcase ? 0.05 : 0.14),
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

  const hullMesh = new THREE.Mesh(geometry, hullMaterial);
  hullMesh.userData.sharedGeometry = true;
  group.add(hullMesh);

  // Structural polygon crease wireframe for classic Elite/Alite faceted legibility
  const edgesGeo = new THREE.EdgesGeometry(geometry, 14);
  const edgeColor = accentColor.clone().lerp(new THREE.Color(0xe2f5ff), 0.45);
  const edgeMat = new THREE.LineBasicMaterial({
    color: edgeColor,
    transparent: true,
    opacity: entry.category === 'station' ? 0.52 : showcase ? 0.44 : 0.56,
  });
  const edges = new THREE.LineSegments(edgesGeo, edgeMat);
  group.add(edges);

  let thrusterGroup: THREE.Group | null = null;

  if (metrics && entry.category === 'ship') {
    // Engine nozzles & plasma exhaust plumes
    if (entry.thrusters !== 'none') {
      const plumeColor =
        accentHex === 0xff4444 || accentHex === 0xf43f5e ? 0xff7b29 : 0x38e8ff;
      const { housingGroup, plumeGroup } = buildThrusterAssembly(
        entry.thrusters,
        metrics,
        plumeColor
      );
      plumeGroup.visible = thrustersActive;
      group.add(housingGroup);
      group.add(plumeGroup);
      thrusterGroup = plumeGroup;
    }

    // Subtle port (red) & starboard (green) navigation beacons near wingtips
    const beaconRadius = Math.max(metrics.width * 0.022, 0.024);
    const beaconGeo = new THREE.SphereGeometry(beaconRadius, 6, 6);
    const portMat = new THREE.MeshBasicMaterial({ color: 0xff4d4d });
    const starboardMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });

    const portBeacon = new THREE.Mesh(beaconGeo, portMat);
    portBeacon.position.set(-metrics.halfSize.x * 0.86, 0, metrics.rearZ * 0.35);
    group.add(portBeacon);

    const starboardBeacon = new THREE.Mesh(beaconGeo.clone(), starboardMat);
    starboardBeacon.position.set(metrics.halfSize.x * 0.86, 0, metrics.rearZ * 0.35);
    group.add(starboardBeacon);
  } else if (metrics && entry.category === 'station') {
    // Glowing docking bay beacon frame on the station's -Z docking axis
    const slotW = metrics.width * 0.28;
    const slotH = metrics.height * 0.11;
    const slotZ = metrics.noseZ - 0.015;

    const frameGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(slotW, slotH, 0.04));
    const frameMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
    const frame = new THREE.LineSegments(frameGeo, frameMat);
    frame.position.set(0, 0, slotZ);
    group.add(frame);

    const bayGlowGeo = new THREE.PlaneGeometry(slotW * 0.86, slotH * 0.72);
    const bayGlowMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });
    const bayGlow = new THREE.Mesh(bayGlowGeo, bayGlowMat);
    bayGlow.position.set(0, 0, slotZ + 0.01);
    group.add(bayGlow);
  }

  // Apply world-space scale unless caller requested normalized preview geometry
  if (!normalized) {
    const desiredExtent = targetExtent ?? entry.flightScale;
    const s = desiredExtent / 2.0;
    group.scale.setScalar(s);
  }

  return { group, thruster: thrusterGroup, metrics };
};

/**
 * Builds an authentic rotating orbital starport (Coriolis, Dodecahedron, or Icosahedron)
 * scaled to match the celestial body's visual extent. Always resolves to a station hull.
 */
export const createStationMesh = (
  stationType: string = 'Coriolis',
  radius: number = 75
): THREE.Group => {
  const stationKey = resolveStationModelKey(stationType);
  const { group } = createShipMesh(stationKey, 0x38bdf8, {
    normalized: false,
    targetExtent: radius * 1.45,
    showcase: true,
  });
  return group;
};

/**
 * Builds an authentic Oolite cargo canister mesh for floating salvage.
 */
export const createSalvageMesh = (extent: number = 10): THREE.Group => {
  const { group } = createShipMesh('Cargo Canister', 0xf59e0b, {
    normalized: false,
    targetExtent: extent,
    showcase: false,
  });
  return group;
};

/**
 * Builds an authentic Oolite homing missile mesh with active booster flame.
 */
export const createMissileMesh = (extent: number = 10): THREE.Group => {
  const { group } = createShipMesh('Missile', 0xef4444, {
    normalized: false,
    targetExtent: extent,
    thrustersActive: true,
  });
  return group;
};
