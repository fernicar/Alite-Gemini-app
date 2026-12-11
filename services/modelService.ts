/// <reference types="vite/client" />
import * as THREE from 'three';
import { parseDatModel, DatModelMetrics } from '../utils/datParser';
import { getModelCatalogEntry, resolveModelKey } from '../data/shipMapping';

// Eagerly bundle all authentic Oolite/Alite `.dat.txt` models as raw strings at build time.
// Zero network latency, zero 404s, and zero external image/texture dependencies.
const RAW_DAT_MODULES = import.meta.glob<string>(
  '../assets/plugins/so.oxp/Models/*.dat.txt',
  { query: '?raw', import: 'default', eager: true }
);

const RAW_MODELS_BY_KEY: Record<string, string> = {};
for (const [filePath, rawContent] of Object.entries(RAW_DAT_MODULES)) {
  const match = filePath.match(/([^/]+)\.dat\.txt$/i);
  if (match && typeof rawContent === 'string') {
    RAW_MODELS_BY_KEY[match[1].toLowerCase()] = rawContent;
  }
}

class ModelService {
  private geometryCache = new Map<string, THREE.BufferGeometry>();

  public getAvailableModelKeys(): string[] {
    return Object.keys(RAW_MODELS_BY_KEY).sort();
  }

  public hasModel(typeOrKey: string): boolean {
    const key = resolveModelKey(typeOrKey);
    return Boolean(RAW_MODELS_BY_KEY[key] || RAW_MODELS_BY_KEY[key.replace(/_/g, '')]);
  }

  public loadModel(shipType: string): Promise<THREE.BufferGeometry> {
    return Promise.resolve(this.getNormalizedGeometry(shipType));
  }

  /**
   * Returns a cached, centered, -Z-facing BufferGeometry normalized so its
   * largest bounding-box axis equals 2.0 (fits inside [-1, 1]).
   */
  public getNormalizedGeometry(typeOrKey: string): THREE.BufferGeometry {
    const resolvedKey = resolveModelKey(typeOrKey);
    const actualKey = RAW_MODELS_BY_KEY[resolvedKey]
      ? resolvedKey
      : RAW_MODELS_BY_KEY[resolvedKey.replace(/_/g, '')]
      ? resolvedKey.replace(/_/g, '')
      : 'cobra_mk_iii';

    const cached = this.geometryCache.get(actualKey);
    if (cached) return cached;

    const rawText = RAW_MODELS_BY_KEY[actualKey] || RAW_MODELS_BY_KEY['cobra_mk_iii'];
    const entry = getModelCatalogEntry(actualKey);

    if (rawText) {
      const geo = parseDatModel(rawText, {
        category: entry.category,
        normalizeExtent: 2.0,
      });
      this.geometryCache.set(actualKey, geo);
      return geo;
    }

    // Ultra-safe emergency fallback if glob ever returned empty
    const fallback = new THREE.OctahedronGeometry(1, 0);
    fallback.computeBoundingBox();
    fallback.computeBoundingSphere();
    this.geometryCache.set(actualKey, fallback);
    return fallback;
  }

  public getCachedGeometry(shipType: string): THREE.BufferGeometry {
    return this.getNormalizedGeometry(shipType);
  }

  /**
   * Loads a companion submesh (such as `coriolis_dock`, `dodec_dock`, `icosaeder_dock`)
   * using the exact center & scale factor of its host parent model so vertices lock flush.
   */
  public getSubmeshGeometry(submeshKey: string, parentKey: string): THREE.BufferGeometry | null {
    const cleanSub = submeshKey.toLowerCase();
    const rawText = RAW_MODELS_BY_KEY[cleanSub];
    if (!rawText) return null;

    const cacheKey = `${cleanSub}::parent::${resolveModelKey(parentKey)}`;
    const cached = this.geometryCache.get(cacheKey);
    if (cached) return cached;

    const parentMetrics = this.getModelMetrics(parentKey);
    if (!parentMetrics) return null;

    const geo = parseDatModel(rawText, {
      category: 'station',
      overrideCenter: parentMetrics.rawCenter,
      overrideScaleFactor: parentMetrics.scaleFactor,
    });
    this.geometryCache.set(cacheKey, geo);
    return geo;
  }

  public getModelMetrics(typeOrKey: string): DatModelMetrics | null {
    const geo = this.getNormalizedGeometry(typeOrKey);
    return (geo.userData.metrics as DatModelMetrics | undefined) ?? null;
  }
}

export const modelService = new ModelService();
