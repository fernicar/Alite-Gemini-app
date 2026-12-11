import React, { useEffect, useRef, useState } from 'react';
import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import { Target, NpcEntity, CelestialEntity } from '../App';
import { Salvage } from '../types';
import { playerController3D, FlightControlMode } from '../services/playerController3D';
import { computeSlotRollMismatch } from './SystemView';
import { ShipEquipmentCapabilities } from '../services/stationService';

interface SystemViewHUDProps {
  shipBody: CANNON.Body | null;
  pressedKeys: Set<string>;
  target: Target;
  energyPips: { sys: number; eng: number; wep: number };
  camera: THREE.Camera | null;
  npcs: NpcEntity[];
  celestials: CelestialEntity[];
  salvage: Salvage[];
  isFuelScooping?: boolean;
  hasDockingComputer?: boolean;
  equipmentCaps?: ShipEquipmentCapabilities;
  isCloaked?: boolean;
  isEcmActive?: boolean;
  hasIncomingMissile?: boolean;
  canDock?: boolean;
  missileStatus?: 'unarmed' | 'armed' | 'locked';
  latestNotice?: { title: string; detail: string; kind: string } | null;
  stationRollRef: React.MutableRefObject<number>;
  flightMode: FlightControlMode;
  cameraMode: 'COCKPIT' | 'CHASE';
  onToggleFlightMode: () => void;
  onToggleCameraMode: () => void;
}

const Pip: React.FC<{ active: boolean }> = ({ active }) => (
  <div
    className={`w-2 h-3 border border-cyan-400 ${
      active ? 'bg-cyan-400 shadow-[0_0_5px_rgba(34,211,238,0.8)]' : 'bg-transparent opacity-30'
    }`}
  />
);

export const SystemViewHUD: React.FC<SystemViewHUDProps> = ({
  shipBody,
  target,
  energyPips,
  camera,
  npcs,
  celestials,
  salvage,
  isFuelScooping,
  hasDockingComputer,
  equipmentCaps,
  isCloaked,
  isEcmActive,
  hasIncomingMissile,
  canDock,
  missileStatus,
  latestNotice,
  stationRollRef,
  flightMode,
}) => {
  const [telemetry, setTelemetry] = useState({ speed: 0, throttlePct: 0 });
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const radarCanvasRef = useRef<HTMLCanvasElement>(null);
  const compassCanvasRef = useRef<HTMLCanvasElement>(null);
  const panoramicCanvasRef = useRef<HTMLCanvasElement>(null);

  const liveDataRef = useRef({ target, npcs, celestials, salvage, camera, flightMode });
  useEffect(() => {
    liveDataRef.current = { target, npcs, celestials, salvage, camera, flightMode };
  }, [target, npcs, celestials, salvage, camera, flightMode]);

  // Keep full-viewport overlay canvas crisp on resize
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const syncSize = () => {
      const w = Math.max(parent.clientWidth, 1);
      const h = Math.max(parent.clientHeight, 1);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(parent);
    return () => ro.disconnect();
  }, []);

  // Main 60fps HUD Render Loop (Overlay Reticle + 3D Target Brackets + Roll Guide + Scanner + Compass)
  useEffect(() => {
    if (!shipBody) return;

    let animationFrameId = 0;
    let lastTelemetryPush = 0;
    const projVec = new THREE.Vector3();

    const render = (now: number) => {
      const {
        target: curTarget,
        npcs: curNpcs,
        celestials: curCelestials,
        salvage: curSalvage,
        camera: curCamera,
        flightMode: curFlightMode,
      } = liveDataRef.current;

      const inverseRotation = shipBody.quaternion.inverse();
      const transformToLocal = (worldPos: CANNON.Vec3): CANNON.Vec3 => {
        const relativePos = worldPos.vsub(shipBody.position);
        return inverseRotation.vmult(relativePos);
      };

      const stationEntity = curCelestials.find(c => c.data.type === 'Station');
      const stationDist = stationEntity
        ? shipBody.position.distanceTo(stationEntity.body.position)
        : Infinity;

      // --- 1. Full-Viewport 3D HUD Overlay Canvas ---
      const overlay = overlayCanvasRef.current;
      if (overlay) {
        const ctx = overlay.getContext('2d');
        if (ctx) {
          const w = overlay.width;
          const h = overlay.height;
          const cx = w / 2;
          const cy = h / 2;
          ctx.clearRect(0, 0, w, h);

          // A. Virtual Joystick Center Reticle + Deadzone + Deflection Tether
          const stick = playerController3D.getVirtualStickState();
          const deadzoneR = Math.min(w, h) * 0.042;
          const reticleColor = curFlightMode === 'LANDING' ? '#34d399' : '#22d3ee';

          // Center fixed gunsight
          ctx.strokeStyle = curFlightMode === 'LANDING' ? 'rgba(52,211,153,0.75)' : 'rgba(34,211,238,0.75)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          // Horizontal ticks
          ctx.moveTo(cx - 18, cy);
          ctx.lineTo(cx - 6, cy);
          ctx.moveTo(cx + 6, cy);
          ctx.lineTo(cx + 18, cy);
          // Vertical ticks
          ctx.moveTo(cx, cy - 14);
          ctx.lineTo(cx, cy - 6);
          ctx.moveTo(cx, cy + 6);
          ctx.lineTo(cx, cy + 14);
          ctx.stroke();

          // Center dot
          ctx.fillStyle = reticleColor;
          ctx.beginPath();
          ctx.arc(cx, cy, 1.8, 0, Math.PI * 2);
          ctx.fill();

          // Subtle deadzone ring
          ctx.strokeStyle = curFlightMode === 'LANDING' ? 'rgba(52,211,153,0.22)' : 'rgba(34,211,238,0.20)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(cx, cy, deadzoneR, 0, Math.PI * 2);
          ctx.stroke();

          // Live virtual-joystick deflection line & cursor pip
          if (stick.active) {
            const px = cx + stick.rawX * (w * 0.42);
            const py = cy + stick.rawY * (h * 0.42);
            const distFromCenter = Math.hypot(px - cx, py - cy);

            if (distFromCenter > deadzoneR * 0.7) {
              ctx.strokeStyle =
                curFlightMode === 'LANDING' ? 'rgba(52,211,153,0.45)' : 'rgba(34,211,238,0.42)';
              ctx.lineWidth = 1.25;
              ctx.setLineDash([4, 4]);
              ctx.beginPath();
              ctx.moveTo(cx, cy);
              ctx.lineTo(px, py);
              ctx.stroke();
              ctx.setLineDash([]);
            }

            ctx.strokeStyle = reticleColor;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(px, py, 5, 0, Math.PI * 2);
            ctx.stroke();
          }

          // B. 3D Projected Station Waypoint Diamond (helpful navigation beacon)
          if (curCamera && stationEntity) {
            projVec.set(
              stationEntity.body.position.x,
              stationEntity.body.position.y,
              stationEntity.body.position.z
            );
            projVec.project(curCamera);
            const inFront = projVec.z < 1;
            const sx = (projVec.x * 0.5 + 0.5) * w;
            const sy = (-projVec.y * 0.5 + 0.5) * h;

            if (inFront && sx > 24 && sx < w - 24 && sy > 24 && sy < h - 24) {
              ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(sx, sy - 11);
              ctx.lineTo(sx + 11, sy);
              ctx.lineTo(sx, sy + 11);
              ctx.lineTo(sx - 11, sy);
              ctx.closePath();
              ctx.stroke();

              ctx.font = '10px monospace';
              ctx.fillStyle = 'rgba(125, 211, 252, 0.9)';
              ctx.textAlign = 'center';
              ctx.fillText(`STATION ${Math.round(stationDist)}m`, sx, sy + 24);
            }
          }

          // C. 3D Projected Target Bracket + Off-Screen Edge Arrow
          if (curCamera && curTarget) {
            const tBody = curTarget.entity.body;
            const tDist = shipBody.position.distanceTo(tBody.position);
            const isAsteroid = curTarget.type === 'npc' && curTarget.entity.data.type === 'Asteroid';
            const isHostile = curTarget.type === 'npc' && curTarget.entity.data.isHostile;
            const tColor = isAsteroid ? '#d6d3d1' : isHostile ? '#fb7185' : '#34d399';

            projVec.set(tBody.position.x, tBody.position.y, tBody.position.z);
            projVec.project(curCamera);

            const isBehind = projVec.z > 1;
            let sx = (projVec.x * 0.5 + 0.5) * w;
            let sy = (-projVec.y * 0.5 + 0.5) * h;

            if (isBehind) {
              sx = w - sx;
              sy = h - sy;
            }

            const margin = 38;
            const onScreen = !isBehind && sx >= margin && sx <= w - margin && sy >= margin && sy <= h - margin;

            if (onScreen) {
              const boxR = Math.max(18, Math.min(46, 26000 / Math.max(300, tDist)));
              const corner = Math.max(6, boxR * 0.35);
              ctx.strokeStyle = tColor;
              ctx.lineWidth = 1.8;

              // 4 corner tactical brackets
              ctx.beginPath();
              // Top-left
              ctx.moveTo(sx - boxR, sy - boxR + corner);
              ctx.lineTo(sx - boxR, sy - boxR);
              ctx.lineTo(sx - boxR + corner, sy - boxR);
              // Top-right
              ctx.moveTo(sx + boxR - corner, sy - boxR);
              ctx.lineTo(sx + boxR, sy - boxR);
              ctx.lineTo(sx + boxR, sy - boxR + corner);
              // Bottom-right
              ctx.moveTo(sx + boxR, sy + boxR - corner);
              ctx.lineTo(sx + boxR, sy + boxR);
              ctx.lineTo(sx + boxR - corner, sy + boxR);
              // Bottom-left
              ctx.moveTo(sx - boxR + corner, sy + boxR);
              ctx.lineTo(sx - boxR, sy + boxR);
              ctx.lineTo(sx - boxR, sy + boxR - corner);
              ctx.stroke();

              // Target label & distance
              ctx.font = 'bold 11px monospace';
              ctx.fillStyle = tColor;
              ctx.textAlign = 'center';
              ctx.fillText(`${curTarget.entity.data.name}`, sx, sy - boxR - 7);
              ctx.font = '10px monospace';
              ctx.fillStyle = '#e2e8f0';
              ctx.fillText(`${Math.round(tDist)}m`, sx, sy + boxR + 14);
            } else {
              // Clamp to viewport edge & draw directional chevron arrow
              const angle = Math.atan2(sy - cy, sx - cx);
              const rx = w / 2 - 32;
              const ry = h / 2 - 32;
              const cosA = Math.cos(angle);
              const sinA = Math.sin(angle);
              const tScale = Math.min(
                Math.abs(cosA) > 1e-4 ? rx / Math.abs(cosA) : Infinity,
                Math.abs(sinA) > 1e-4 ? ry / Math.abs(sinA) : Infinity
              );
              const ex = cx + cosA * tScale;
              const ey = cy + sinA * tScale;

              ctx.save();
              ctx.translate(ex, ey);
              ctx.rotate(angle);
              ctx.fillStyle = tColor;
              ctx.beginPath();
              ctx.moveTo(10, 0);
              ctx.lineTo(-7, -6);
              ctx.lineTo(-4, 0);
              ctx.lineTo(-7, 6);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
          }

          // D. Station Docking Slot Roll-Alignment Guide (active in LANDING mode or within 1500m of Station)
          if (stationEntity && (curFlightMode === 'LANDING' || stationDist < 1500)) {
            const stationRoll = stationRollRef.current;
            const mismatch = computeSlotRollMismatch(shipBody, stationRoll);
            const isAligned = Math.abs(mismatch) < 0.3;
            const onPlanetSide = shipBody.position.z < stationEntity.body.position.z;
            const rollKeys = playerController3D.isRollStrafeSwapped() ? 'Q/E' : 'A/D';

            const gx = cx;
            const gy = cy + Math.min(138, h * 0.24);
            const gr = 34;

            // Subtle dark backing disc
            ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
            ctx.beginPath();
            ctx.arc(gx, gy, gr + 6, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = !onPlanetSide
              ? 'rgba(56, 189, 248, 0.72)'
              : isAligned
              ? 'rgba(52, 211, 153, 0.85)'
              : 'rgba(245, 158, 11, 0.72)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(gx, gy, gr, 0, Math.PI * 2);
            ctx.stroke();

            // Rotating station slot rectangle (exact 1:1 cockpit screen angle)
            ctx.save();
            ctx.translate(gx, gy);
            ctx.rotate(mismatch);
            ctx.strokeStyle = !onPlanetSide ? '#38bdf8' : isAligned ? '#34d399' : '#f59e0b';
            ctx.lineWidth = 2.2;
            ctx.strokeRect(-24, -8, 48, 16);
            ctx.restore();

            // Fixed player ship wings horizon bar
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(gx - 28, gy);
            ctx.lineTo(gx - 7, gy);
            ctx.moveTo(gx + 7, gy);
            ctx.lineTo(gx + 28, gy);
            // Center nose triangle
            ctx.moveTo(gx, gy - 4);
            ctx.lineTo(gx - 4, gy + 3);
            ctx.lineTo(gx + 4, gy + 3);
            ctx.closePath();
            ctx.stroke();

            // Label beneath roll guide
            ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = !onPlanetSide ? '#7dd3fc' : isAligned ? '#6ee7b7' : '#fcd34d';
            ctx.fillText(
              !onPlanetSide
                ? 'BAY FACES PLANET — LOOP TO FRONT'
                : isAligned
                ? 'SLOT ROLL ALIGNED'
                : `ROLL [${rollKeys}] TO MATCH SLOT`,
              gx,
              gy + gr + 18
            );
            ctx.font = '10px monospace';
            ctx.fillStyle = '#94a3b8';
            ctx.fillText(
              `BAY ${Math.round(stationDist)}m • [C] QUICK DOCK`,
              gx,
              gy + gr + 31
            );
          }
        }
      }

      // --- 2. Classic Elite 3D Scanner (Bottom Left) ---
      const radarCanvas = radarCanvasRef.current;
      if (radarCanvas) {
        const ctx = radarCanvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, radarCanvas.width, radarCanvas.height);

          const radarRadius = 70;
          const center = { x: radarCanvas.width / 2, y: radarCanvas.height / 2 };
          const range = 3600;
          const scale = radarRadius / range;

          // Scanner ellipse grid
          ctx.fillStyle = 'rgba(2, 18, 28, 0.86)';
          ctx.beginPath();
          ctx.arc(center.x, center.y, radarRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
          ctx.lineWidth = 1;
          ctx.stroke();

          // Inner range ring + crosshairs
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
          ctx.beginPath();
          ctx.arc(center.x, center.y, radarRadius * 0.5, 0, Math.PI * 2);
          ctx.moveTo(center.x - radarRadius, center.y);
          ctx.lineTo(center.x + radarRadius, center.y);
          ctx.moveTo(center.x, center.y - radarRadius);
          ctx.lineTo(center.x, center.y + radarRadius);
          ctx.stroke();

          // Player triangle
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(center.x, center.y - 4);
          ctx.lineTo(center.x - 3, center.y + 3);
          ctx.lineTo(center.x + 3, center.y + 3);
          ctx.fill();

          const drawBlip = (worldPos: CANNON.Vec3, color: string, size: number) => {
            const localPos = transformToLocal(worldPos);
            let bx = localPos.x * scale;
            let by = localPos.z * scale;

            const dist = Math.hypot(bx, by);
            if (dist > radarRadius - 3) {
              const angle = Math.atan2(by, bx);
              bx = Math.cos(angle) * (radarRadius - 3);
              by = Math.sin(angle) * (radarRadius - 3);
            }

            // 3D height stalk (classic Elite vertical lollipop!)
            const yOffset = Math.max(-18, Math.min(18, -localPos.y * scale * 1.6));
            if (Math.abs(yOffset) > 1.5) {
              ctx.strokeStyle = color;
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(center.x + bx, center.y + by);
              ctx.lineTo(center.x + bx, center.y + by + yOffset);
              ctx.stroke();
            }

            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(center.x + bx, center.y + by + yOffset, size, 0, Math.PI * 2);
            ctx.fill();
          };

          curCelestials.forEach(c =>
            drawBlip(
              c.body.position,
              c.data.type === 'Station' ? '#22d3ee' : c.data.type === 'Planet' ? '#60a5fa' : '#facc15',
              c.data.type === 'Station' ? 3.5 : 4
            )
          );
          curNpcs.forEach(n =>
            drawBlip(
              n.body.position,
              n.data.type === 'Asteroid' ? '#a8a29e' : n.data.isHostile ? '#fb7185' : '#34d399',
              2.5
            )
          );
          curSalvage.forEach(s => drawBlip(new CANNON.Vec3(s.position.x, s.position.y, s.position.z), '#cbd5e1', 2));
        }
      }

      // --- 3. Classic Elite 3D Compass Ball (points directly to Station & Locked Target in 3D!) ---
      const compassCanvas = compassCanvasRef.current;
      if (compassCanvas) {
        const ctx = compassCanvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, compassCanvas.width, compassCanvas.height);
          const r = 24;
          const cx = compassCanvas.width / 2;
          const cy = compassCanvas.height / 2;

          ctx.fillStyle = 'rgba(2, 18, 28, 0.86)';
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          ctx.strokeStyle = 'rgba(34, 211, 238, 0.2)';
          ctx.beginPath();
          ctx.moveTo(cx - r, cy);
          ctx.lineTo(cx + r, cy);
          ctx.moveTo(cx, cy - r);
          ctx.lineTo(cx, cy + r);
          ctx.stroke();

          const drawCompassPip = (worldPos: CANNON.Vec3, color: string) => {
            const local = transformToLocal(worldPos);
            const len = local.length();
            if (len < 1e-3) return;
            const nx = local.x / len;
            const ny = local.y / len;
            const nz = local.z / len; // -1 is straight ahead!
            const px = cx + nx * (r - 4);
            const py = cy - ny * (r - 4);
            const inFront = nz <= 0;

            ctx.beginPath();
            ctx.arc(px, py, 3.2, 0, Math.PI * 2);
            if (inFront) {
              ctx.fillStyle = color;
              ctx.fill();
            } else {
              ctx.strokeStyle = color;
              ctx.lineWidth = 1.6;
              ctx.stroke();
            }
          };

          if (stationEntity) {
            drawCompassPip(stationEntity.body.position, '#22d3ee');
          }
          if (curTarget) {
            const isAsteroid = curTarget.type === 'npc' && curTarget.entity.data.type === 'Asteroid';
            const isHostile = curTarget.type === 'npc' && curTarget.entity.data.isHostile;
            drawCompassPip(
              curTarget.entity.body.position,
              isAsteroid ? '#a8a29e' : isHostile ? '#fb7185' : '#34d399'
            );
          }
        }
      }

      // --- 4. Panoramic Azimuth Strip (Top Center) ---
      const panoCanvas = panoramicCanvasRef.current;
      if (panoCanvas) {
        const ctx = panoCanvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, panoCanvas.width, panoCanvas.height);
          const width = panoCanvas.width;
          const height = panoCanvas.height;

          ctx.fillStyle = 'rgba(2, 18, 28, 0.65)';
          ctx.fillRect(0, 0, width, height);
          ctx.strokeStyle = '#0e7490';
          ctx.strokeRect(0, 0, width, height);

          ctx.strokeStyle = '#f97316';
          ctx.beginPath();
          ctx.moveTo(width / 2, 0);
          ctx.lineTo(width / 2, height);
          ctx.stroke();

          const drawPanoBlip = (worldPos: CANNON.Vec3, color: string, hBar: number) => {
            const localPos = transformToLocal(worldPos);
            const angle = Math.atan2(localPos.x, -localPos.z);
            const fov = Math.PI;
            if (Math.abs(angle) > fov / 2) return;
            const x = (angle / (fov / 2)) * (width / 2) + width / 2;
            ctx.fillStyle = color;
            ctx.fillRect(x - 2, height / 2 - hBar / 2, 4, hBar);
          };

          curCelestials.forEach(c =>
            drawPanoBlip(
              c.body.position,
              c.data.type === 'Station' ? '#22d3ee' : c.data.type === 'Planet' ? '#60a5fa' : '#facc15',
              16
            )
          );
          curNpcs.forEach(n =>
            drawPanoBlip(
              n.body.position,
              n.data.type === 'Asteroid' ? '#a8a29e' : n.data.isHostile ? '#fb7185' : '#34d399',
              10
            )
          );
          curSalvage.forEach(s =>
            drawPanoBlip(new CANNON.Vec3(s.position.x, s.position.y, s.position.z), '#cbd5e1', 8)
          );
        }
      }

      // Throttle React numeric state update to ~12 Hz to keep frame times flat
      if (now - lastTelemetryPush > 80) {
        lastTelemetryPush = now;
        setTelemetry({
          speed: Math.round(shipBody.velocity.length()),
          throttlePct: Math.round(playerController3D.getThrottle() * 100),
        });
      }

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animationFrameId);
  }, [shipBody, stationRollRef]);

  const throttleBarWidth = Math.min(100, Math.abs(telemetry.throttlePct));
  const isReverse = telemetry.throttlePct < 0;

  return (
    <div className="absolute inset-0 pointer-events-none font-orbitron">
      {/* Full-Viewport 60fps 3D Reticle, Target Brackets & Roll Alignment Canvas */}
      <canvas ref={overlayCanvasRef} className="absolute inset-0 w-full h-full z-10" />

      {/* Panoramic Radar (Top Center) */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 w-[480px] max-w-[55%] h-[34px] z-20">
        <canvas
          ref={panoramicCanvasRef}
          width={600}
          height={40}
          className="w-full h-full rounded border border-cyan-500/50 bg-slate-950/60"
        />
      </div>

      {/* Transient Flight Alerts */}
      <div className="absolute top-14 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 z-20">
        {hasIncomingMissile && (
          <div className="px-3.5 py-1 rounded bg-red-950/95 border-2 border-red-400 text-red-100 text-xs font-mono font-bold animate-pulse shadow-[0_0_14px_rgba(239,68,68,0.65)]">
            {equipmentCaps?.ecmCapable
              ? 'WARNING: INCOMING MISSILE — ACTIVATE E.C.M. [G]'
              : 'WARNING: INCOMING MISSILE — EVASIVE MANEUVERS!'}
          </div>
        )}
        {isEcmActive && (
          <div className="px-3 py-1 rounded bg-cyan-950/95 border border-cyan-300 text-cyan-200 text-xs font-mono font-bold shadow-[0_0_12px_rgba(34,211,238,0.5)]">
            [E] E.C.M. COUNTERMEASURES ACTIVE
          </div>
        )}
        {isCloaked && (
          <div className="px-3 py-1 rounded bg-indigo-950/95 border border-cyan-400/70 text-cyan-200 text-[11px] font-mono">
            CLOAKING FIELD ACTIVE — SENSORS MASKED [K]
          </div>
        )}
        {missileStatus === 'locked' && (
          <div className="px-3 py-1 rounded bg-red-950/90 border border-red-400 text-red-200 text-[11px] font-mono animate-pulse">
            MISSILE LOCKED — RIGHT-CLICK OR [SPACE] TO LAUNCH
          </div>
        )}
        {missileStatus === 'armed' && (
          <div className="px-3 py-1 rounded bg-amber-950/90 border border-amber-400 text-amber-200 text-[11px] font-mono">
            MISSILE ARMED — SELECT TARGET [T]
          </div>
        )}
        {isFuelScooping && (
          <div className="px-3 py-1 rounded bg-amber-950/90 border border-amber-400/70 text-amber-200 text-xs font-mono animate-pulse">
            SOLAR FUEL SCOOP ACTIVE — HARVESTING HYDROGEN
          </div>
        )}
        {canDock && (
          <div className="px-3 py-1 rounded bg-emerald-950/90 border border-emerald-400/80 text-emerald-200 text-xs font-mono">
            {hasDockingComputer
              ? 'DOCKING COMPUTER LOCKED — PRESS [C] TO DOCK'
              : 'DOCKING CLEARANCE GRANTED — PRESS [C] OR FLY INTO SLOT'}
          </div>
        )}
        {latestNotice && (
          <div className="px-4 py-1.5 rounded bg-slate-950/95 border border-cyan-400/60 text-center shadow-lg">
            <p className="text-xs text-cyan-300 font-bold">{latestNotice.title}</p>
            <p className="text-[11px] font-mono text-slate-300">{latestNotice.detail}</p>
          </div>
        )}
      </div>

      {/* Bottom-Left: Classic Elite 3D Scanner + 3D Compass Ball */}
      <div className="absolute bottom-4 left-4 flex items-end gap-3 z-20">
        <div className="w-[150px] h-[150px] bg-slate-950/85 rounded-full border border-cyan-500/50 flex items-center justify-center shadow-[0_0_20px_rgba(0,229,255,0.2)]">
          <canvas ref={radarCanvasRef} width={150} height={150} className="w-full h-full rounded-full" />
        </div>
        <div className="flex flex-col items-center gap-1">
          <div className="w-[56px] h-[56px] bg-slate-950/85 rounded-full border border-cyan-500/50 flex items-center justify-center">
            <canvas ref={compassCanvasRef} width={56} height={56} className="w-full h-full rounded-full" />
          </div>
          <span className="text-[9px] font-mono text-cyan-300/80 tracking-wider">COMPASS</span>
        </div>
      </div>

      {/* Bottom-Center: Energy Pips (no backdrop-blur over WebGL) */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex flex-col gap-1 bg-slate-950/85 px-3 py-2 rounded border border-cyan-500/40 z-20">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[10px] font-bold text-cyan-400 w-6">SYS</span>
          <div className="flex gap-1">
            {[...Array(4)].map((_, i) => (
              <Pip key={i} active={i < energyPips.sys} />
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[10px] font-bold text-cyan-400 w-6">ENG</span>
          <div className="flex gap-1">
            {[...Array(4)].map((_, i) => (
              <Pip key={i} active={i < energyPips.eng} />
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[10px] font-bold text-cyan-400 w-6">WEP</span>
          <div className="flex gap-1">
            {[...Array(4)].map((_, i) => (
              <Pip key={i} active={i < energyPips.wep} />
            ))}
          </div>
        </div>
      </div>

      {/* Bottom-Right: Throttle Gauge & Speed Readout */}
      <div className="absolute bottom-5 right-5 bg-slate-950/85 px-3.5 py-2.5 rounded border border-cyan-500/40 z-20 min-w-[165px]">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[10px] font-mono text-slate-400">SPEED</span>
          <span className="text-cyan-300 text-lg font-bold leading-none">
            {telemetry.speed} <span className="text-[10px] text-cyan-500">m/s</span>
          </span>
        </div>
        <div className="mt-2">
          <div className="flex justify-between text-[10px] font-mono mb-1">
            <span className={flightMode === 'LANDING' ? 'text-emerald-300' : 'text-slate-400'}>
              {flightMode === 'LANDING' ? 'THR (PRECISION)' : 'THROTTLE'}
            </span>
            <span className={isReverse ? 'text-amber-300' : 'text-cyan-200'}>
              {telemetry.throttlePct > 0 ? `+${telemetry.throttlePct}%` : `${telemetry.throttlePct}%`}
            </span>
          </div>
          <div className="w-full h-2 bg-slate-800 rounded overflow-hidden border border-slate-700">
            <div
              className={`h-full transition-all duration-75 ${
                isReverse
                  ? 'bg-amber-400'
                  : flightMode === 'LANDING'
                  ? 'bg-emerald-400'
                  : 'bg-cyan-400'
              }`}
              style={{ width: `${throttleBarWidth}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
