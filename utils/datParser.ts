import * as THREE from 'three';

export interface DatModelMetrics {
  size: THREE.Vector3;
  halfSize: THREE.Vector3;
  noseZ: number;
  rearZ: number;
  width: number;
  height: number;
  length: number;
  vertexCount: number;
  faceCount: number;
  rawCenter: THREE.Vector3;
  scaleFactor: number;
}

export interface ParseDatOptions {
  /** 'ship' applies canopy/engine-plate hull shading; 'station' and 'prop' use architectural panel shading. */
  category?: 'ship' | 'station' | 'prop';
  /** Target length along the model's largest axis (defaults to 2.0 so geometry fits in [-1, 1]). */
  normalizeExtent?: number;
  /** Optional parent-model center override so submeshes (like *_dock) align vertex-for-vertex with their host hull. */
  overrideCenter?: THREE.Vector3;
  /** Optional parent-model scale override so submeshes share the exact scale of their host hull. */
  overrideScaleFactor?: number;
}

interface ParsedFace {
  indices: number[];
  rawColor: [number, number, number];
}

/**
 * Parses an Oolite / Alite `.dat` / `.dat.txt` 3D mesh file into a normalized,
 * right-handed Three.js BufferGeometry facing -Z (standard Three.js forward).
 *
 * Oolite uses a left-handed coordinate system (+X right, +Y up, +Z forward)
 * with clockwise outward face winding. Negating Z transforms directly into
 * Three.js right-handed space (+X right, +Y up, -Z forward) AND converts CW
 * face winding into outward-facing CCW winding automatically.
 */
export const parseDatModel = (
  text: string,
  options: ParseDatOptions = {}
): THREE.BufferGeometry => {
  const {
    category = 'ship',
    normalizeExtent = 2.0,
    overrideCenter,
    overrideScaleFactor,
  } = options;
  const lines = text.split(/\r?\n/);

  const rawVertices: THREE.Vector3[] = [];
  const faces: ParsedFace[] = [];

  type ParseState = 'HEAD' | 'VERTS' | 'FACES' | 'DONE';
  let state: ParseState = 'HEAD';
  let expectedVerts = 0;
  let expectedFaces = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('//') || line.startsWith('#')) continue;

    const tokens = line.split(/[,\s]+/).filter(Boolean);
    if (tokens.length === 0) continue;

    const head = tokens[0].toUpperCase();

    if (head === 'TEXTURES' || head === 'NAMES' || head === 'SMOOTH_GROUPS' || head === 'END') {
      state = 'DONE';
      break;
    }

    if (state === 'HEAD') {
      if (head === 'NVERTS' || head === 'NVERTEX') {
        expectedVerts = parseInt(tokens[1], 10) || 0;
      } else if (head === 'NFACES') {
        expectedFaces = parseInt(tokens[1], 10) || 0;
      } else if (head === 'VERTEX') {
        state = 'VERTS';
      } else if (expectedVerts > 0 && expectedFaces > 0 && !Number.isNaN(parseFloat(tokens[0]))) {
        state = 'VERTS';
        i--;
      }
      continue;
    }

    if (state === 'VERTS') {
      if (head === 'FACES') {
        state = 'FACES';
        continue;
      }
      if (expectedVerts === 0 || rawVertices.length < expectedVerts) {
        const x = parseFloat(tokens[0]);
        const y = parseFloat(tokens[1]);
        const z = parseFloat(tokens[2]);
        if (!Number.isNaN(x) && !Number.isNaN(y) && !Number.isNaN(z)) {
          // Negate Z: Oolite left-handed (+Z forward) -> Three.js right-handed (-Z forward)
          rawVertices.push(new THREE.Vector3(x, y, -z));
        }
      }
      continue;
    }

    if (state === 'FACES') {
      if (expectedFaces > 0 && faces.length >= expectedFaces) continue;

      const nums = tokens.map(Number);
      // Format: r g b nx ny nz nVerts v0 v1 v2 ...
      if (nums.length >= 10 && !Number.isNaN(nums[6])) {
        const nVertsInFace = Math.floor(nums[6]);
        const indices: number[] = [];
        for (let j = 0; j < nVertsInFace; j++) {
          const idx = Math.floor(nums[7 + j]);
          if (!Number.isNaN(idx) && idx >= 0 && idx < rawVertices.length) {
            indices.push(idx);
          }
        }
        if (indices.length >= 3) {
          faces.push({
            indices,
            rawColor: [
              Number.isNaN(nums[0]) ? 160 : nums[0],
              Number.isNaN(nums[1]) ? 160 : nums[1],
              Number.isNaN(nums[2]) ? 160 : nums[2],
            ],
          });
        }
      }
    }
  }

  // Compute raw bounding box to center and uniformly scale
  const rawBox = new THREE.Box3();
  for (const v of rawVertices) {
    rawBox.expandByPoint(v);
  }

  const rawCenter = new THREE.Vector3();
  const rawSize = new THREE.Vector3();
  rawBox.getCenter(rawCenter);
  rawBox.getSize(rawSize);

  const effectiveCenter = overrideCenter ? overrideCenter.clone() : rawCenter;
  const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.0001);
  const scaleFactor = overrideScaleFactor ?? normalizeExtent / maxDim;

  const vertices = rawVertices.map(v =>
    new THREE.Vector3(
      (v.x - effectiveCenter.x) * scaleFactor,
      (v.y - effectiveCenter.y) * scaleFactor,
      (v.z - effectiveCenter.z) * scaleFactor
    )
  );

  const box = new THREE.Box3();
  for (const v of vertices) {
    box.expandByPoint(v);
  }
  const size = new THREE.Vector3();
  box.getSize(size);
  const halfSize = size.clone().multiplyScalar(0.5);

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const triNormal = new THREE.Vector3();
  const centroid = new THREE.Vector3();

  for (let faceIdx = 0; faceIdx < faces.length; faceIdx++) {
    const face = faces[faceIdx];
    const v0 = vertices[face.indices[0]];
    if (!v0) continue;

    // Fan-triangulate N-gon faces cleanly
    for (let j = 1; j < face.indices.length - 1; j++) {
      const v1 = vertices[face.indices[j]];
      const v2 = vertices[face.indices[j + 1]];
      if (!v1 || !v2) continue;

      // Compute true geometric outward face normal (skipping degenerate slivers)
      e1.subVectors(v1, v0);
      e2.subVectors(v2, v0);
      triNormal.crossVectors(e1, e2);
      const areaLen = triNormal.length();
      if (areaLen < 1e-8) continue;
      triNormal.divideScalar(areaLen);

      centroid
        .copy(v0)
        .add(v1)
        .add(v2)
        .multiplyScalar(1 / 3);

      // Deterministic subtle panel-to-panel tonal contrast (no PNG textures needed)
      const panelHash = ((faceIdx * 37 + 13) % 11) / 10; // 0..1
      let r = 0.84 + panelHash * 0.16;
      let g = 0.87 + panelHash * 0.14;
      let b = 0.92 + panelHash * 0.10;

      if (category === 'ship') {
        const relX = halfSize.x > 0 ? Math.abs(centroid.x) / halfSize.x : 0;
        const relY = halfSize.y > 0 ? centroid.y / halfSize.y : 0;
        const relZ = halfSize.z > 0 ? centroid.z / halfSize.z : 0;

        // Rear engine bulkhead plate (+Z is stern)
        if (triNormal.z > 0.72 && relZ > 0.45) {
          r = 0.28;
          g = 0.31;
          b = 0.38;
        }
        // Forward dorsal cockpit canopy facet (-Z is nose, +Y is dorsal)
        else if (
          relY > 0.18 &&
          relZ < 0.08 &&
          relZ > -0.82 &&
          relX < 0.44 &&
          triNormal.y > 0.2 &&
          triNormal.z < -0.08
        ) {
          r = 0.22;
          g = 0.46;
          b = 0.64;
        }
        // Ventral / underbelly plating slightly darker for crisp 3D depth separation
        else if (triNormal.y < -0.45) {
          r *= 0.72;
          g *= 0.74;
          b *= 0.78;
        }
        // Leading edge / wingtip armor trim
        else if (relX > 0.58 && Math.abs(triNormal.y) < 0.55) {
          r *= 0.96;
          g *= 0.99;
          b *= 1.04;
        }
      } else if (category === 'station') {
        const distFromAxis = Math.hypot(centroid.x, centroid.y);
        const radiusApprox = Math.max(halfSize.x, halfSize.y, 0.001);
        // Darkened docking slot / recessed inner bay panels
        if (Math.abs(centroid.z) > halfSize.z * 0.72 && distFromAxis < radiusApprox * 0.32) {
          r = 0.18;
          g = 0.22;
          b = 0.28;
        } else {
          // Architectural bulkhead plating contrast
          const shade = 0.78 + ((faceIdx * 29) % 7) * 0.038;
          r = shade * 0.96;
          g = shade * 0.99;
          b = shade * 1.04;
        }
      } else {
        // Props (canisters, missiles, asteroids, buoys)
        const shade = 0.76 + panelHash * 0.24;
        r = shade;
        g = shade * 0.98;
        b = shade * 0.95;
      }

      positions.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
      normals.push(
        triNormal.x,
        triNormal.y,
        triNormal.z,
        triNormal.x,
        triNormal.y,
        triNormal.z,
        triNormal.x,
        triNormal.y,
        triNormal.z
      );
      colors.push(r, g, b, r, g, b, r, g, b);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const metrics: DatModelMetrics = {
    size,
    halfSize,
    noseZ: box.min.z,
    rearZ: box.max.z,
    width: size.x,
    height: size.y,
    length: size.z,
    vertexCount: vertices.length,
    faceCount: faces.length,
    rawCenter: effectiveCenter,
    scaleFactor,
  };
  geometry.userData.metrics = metrics;

  return geometry;
};
