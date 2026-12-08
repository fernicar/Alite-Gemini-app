import React, { useEffect, useRef } from 'react';

interface HyperspaceViewProps {
  onComplete: () => void;
  duration?: number;
  destinationName?: string;
  distanceLY?: number;
  isGalacticJump?: boolean;
}

interface WarpStar {
  angle: number;
  radius: number;
  z: number;
  speed: number;
  hue: number;
  size: number;
}

interface TunnelRing {
  z: number;
  sides: number;
  rotOffset: number;
  hue: number;
}

export const HyperspaceView: React.FC<HyperspaceViewProps> = ({
  onComplete,
  duration = 3200,
  destinationName,
  distanceLY,
  isGalacticJump = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 1;
    let height = 1;

    const syncSize = () => {
      const parent = canvas.parentElement;
      const w = Math.max(parent ? parent.clientWidth : window.innerWidth, 1);
      const h = Math.max(parent ? parent.clientHeight : window.innerHeight, 1);
      if (w !== width || h !== height) {
        width = w;
        height = h;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
    };
    syncSize();

    const resizeObserver = new ResizeObserver(() => syncSize());
    if (canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }

    // Seed 3D-projected warp star streaks
    const stars: WarpStar[] = [];
    const starCount = 260;
    for (let i = 0; i < starCount; i++) {
      stars.push({
        angle: Math.random() * Math.PI * 2,
        radius: 0.14 + Math.random() * 1.45,
        z: Math.random() * 1.0 + 0.04,
        speed: 0.65 + Math.random() * 0.9,
        hue: isGalacticJump
          ? 265 + Math.random() * 65 // Violet-magenta for inter-galactic jump
          : 185 + Math.random() * 45, // Iconic Elite cyan-blue for local jump
        size: 0.9 + Math.random() * 1.8,
      });
    }

    // Seed classic Elite / Alite concentric expanding witchspace tunnel rings
    const rings: TunnelRing[] = [];
    const ringCount = 16;
    for (let i = 0; i < ringCount; i++) {
      rings.push({
        z: (i + 0.5) / ringCount,
        sides: isGalacticJump ? 8 : 32,
        rotOffset: i * 0.18,
        hue: isGalacticJump ? 280 + (i % 4) * 14 : 188 + (i % 4) * 12,
      });
    }

    let rafId = 0;
    let completed = false;
    const startTime = performance.now();
    let lastTime = startTime;

    const renderFrame = (now: number) => {
      syncSize();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);

      // Ease warp velocity: spool up -> peak witchspace -> emergence
      const warpFactor =
        progress < 0.2
          ? 0.25 + (progress / 0.2) * 1.35
          : progress < 0.84
          ? 1.6 + Math.sin(progress * Math.PI * 3) * 0.18
          : 1.6 + ((progress - 0.84) / 0.16) * 1.4;

      ctx.save();
      ctx.scale(dpr, dpr);

      const cx = width * 0.5;
      const cy = height * 0.5;
      const minDim = Math.min(width, height);
      const focal = minDim * 0.62;

      // Subtle cockpit micro-vibration at peak hyperspace
      const shakeAmp = progress > 0.18 && progress < 0.9 ? 2.2 * (1 - Math.abs(progress - 0.55)) : 0;
      const ox = cx + (Math.random() - 0.5) * shakeAmp * 2;
      const oy = cy + (Math.random() - 0.5) * shakeAmp * 2;

      // Deep witchspace radial backdrop with trailing motion persistence
      ctx.fillStyle = isGalacticJump ? 'rgba(10, 4, 22, 0.34)' : 'rgba(2, 7, 18, 0.34)';
      ctx.fillRect(0, 0, width, height);

      // Central witchspace vortex glow
      const coreRadius = minDim * (0.16 + warpFactor * 0.08);
      const coreGrad = ctx.createRadialGradient(ox, oy, 2, ox, oy, coreRadius);
      if (isGalacticJump) {
        coreGrad.addColorStop(0, 'rgba(240, 171, 252, 0.55)');
        coreGrad.addColorStop(0.45, 'rgba(139, 92, 246, 0.22)');
        coreGrad.addColorStop(1, 'rgba(10, 4, 22, 0)');
      } else {
        coreGrad.addColorStop(0, 'rgba(165, 243, 252, 0.55)');
        coreGrad.addColorStop(0.45, 'rgba(14, 165, 233, 0.22)');
        coreGrad.addColorStop(1, 'rgba(2, 7, 18, 0)');
      }
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(ox, oy, coreRadius, 0, Math.PI * 2);
      ctx.fill();

      // 1. Classic Elite / Alite concentric expanding tunnel rings
      const tunnelSwirl = elapsed * 0.00085;
      for (const ring of rings) {
        ring.z -= dt * 0.62 * warpFactor;
        if (ring.z <= 0.03) {
          ring.z += 1.0;
        }

        const invZ = 1 / ring.z;
        const r = Math.min(minDim * 1.8, focal * 0.24 * invZ);
        const alpha = Math.max(0, Math.min(0.65, (1 - ring.z) * 0.9 * Math.min(1, ring.z * 5)));

        ctx.strokeStyle = `hsla(${ring.hue}, 92%, 68%, ${alpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(1, Math.min(3.5, invZ * 0.45));

        ctx.beginPath();
        if (ring.sides >= 24) {
          ctx.arc(ox, oy, r, 0, Math.PI * 2);
        } else {
          for (let s = 0; s <= ring.sides; s++) {
            const a = tunnelSwirl + ring.rotOffset + (s / ring.sides) * Math.PI * 2;
            const px = ox + Math.cos(a) * r;
            const py = oy + Math.sin(a) * r;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
        }
        ctx.stroke();
      }

      // 2. High-velocity 3D starfield warp streaks
      ctx.lineCap = 'round';
      for (const star of stars) {
        const prevZ = star.z;
        star.z -= dt * star.speed * 0.85 * warpFactor;
        star.angle += dt * 0.16 * warpFactor;

        if (star.z <= 0.025) {
          star.z = 0.95 + Math.random() * 0.25;
          star.angle = Math.random() * Math.PI * 2;
          star.radius = 0.12 + Math.random() * 1.45;
          continue;
        }

        const tailZ = Math.min(1.2, prevZ + 0.045 * warpFactor);
        const x1 = ox + (Math.cos(star.angle) * star.radius * focal) / star.z;
        const y1 = oy + (Math.sin(star.angle) * star.radius * focal) / star.z;
        const x0 = ox + (Math.cos(star.angle) * star.radius * focal) / tailZ;
        const y0 = oy + (Math.sin(star.angle) * star.radius * focal) / tailZ;

        const brightness = Math.min(1, (1 - star.z) * 1.35);
        ctx.strokeStyle = `hsla(${star.hue}, 95%, ${Math.round(62 + brightness * 34)}%, ${(0.25 + brightness * 0.75).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.8, star.size * (0.45 + brightness * 1.35));

        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }

      // 3. Final emergence flash (85% -> 100%)
      if (progress > 0.84) {
        const flashT = (progress - 0.84) / 0.16;
        const flashAlpha = Math.sin(flashT * Math.PI * 0.5) * 0.92;
        ctx.fillStyle = isGalacticJump
          ? `rgba(233, 213, 255, ${flashAlpha.toFixed(3)})`
          : `rgba(207, 250, 254, ${flashAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
      }

      // 4. Clean minimalist jump progress bar near bottom center
      const barW = Math.min(340, width * 0.65);
      const barX = cx - barW * 0.5;
      const barY = height - 56;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(barX, barY, barW, 5);
      ctx.fillStyle = isGalacticJump ? '#c084fc' : '#22d3ee';
      ctx.fillRect(barX, barY, barW * progress, 5);

      ctx.restore();

      if (progress >= 1 && !completed) {
        completed = true;
        onCompleteRef.current();
        return;
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    // Paint clean black initial frame before starting trails
    ctx.fillStyle = '#020612';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
    };
  }, [duration, isGalacticJump]);

  return (
    <div className="fixed inset-0 w-screen h-screen bg-[#020612] z-50 overflow-hidden select-none">
      <canvas ref={canvasRef} className="block w-full h-full" />

      <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 flex flex-col items-center text-center px-4">
        <p className="font-mono text-xs uppercase tracking-[0.4em] text-cyan-300/80 mb-2">
          {isGalacticJump ? 'Galactic Hyperdrive Engaged' : 'Witchspace Tunnel Transit'}
        </p>
        <h2
          className={`text-3xl sm:text-5xl font-orbitron font-bold tracking-[0.35em] ${
            isGalacticJump ? 'text-purple-200' : 'text-cyan-200'
          }`}
        >
          HYPERSPACE
        </h2>
        {destinationName && (
          <p className="mt-3 font-mono text-sm text-slate-200/90 tracking-widest uppercase">
            Destination: <span className="text-orange-300 font-bold">{destinationName}</span>
            {typeof distanceLY === 'number' && distanceLY > 0 ? ` • ${distanceLY.toFixed(1)} LY` : ''}
          </p>
        )}
      </div>
    </div>
  );
};
