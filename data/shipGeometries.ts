import * as THREE from 'three';
import { modelService } from '../services/modelService';
import { getModelCatalogEntry } from './shipMapping';

/**
 * Returns a BufferGeometry for the given ship, station, or prop type sourced
 * from the authentic Oolite `.dat.txt` models in `assets/plugins/so.oxp/Models/`.
 *
 * When `scaleToFlightSize` is true (default for legacy callers), returns a
 * cloned geometry scaled to the ship class's world-space flight dimensions.
 * Otherwise returns the shared normalized geometry (max axis = 2.0).
 */
export const getShipGeometry = (
  type: string,
  scaleToFlightSize: boolean = true
): THREE.BufferGeometry => {
  const normalized = modelService.getNormalizedGeometry(type);
  if (!scaleToFlightSize) {
    return normalized;
  }

  const entry = getModelCatalogEntry(type);
  const scaled = normalized.clone();
  const s = entry.flightScale / 2.0;
  scaled.scale(s, s, s);
  scaled.computeBoundingBox();
  scaled.computeBoundingSphere();
  return scaled;
};
