import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createShipMesh, disposeObject3D } from '../utils/ship3d';
import { getModelCatalogEntry } from '../data/shipMapping';

interface ShipPreviewProps {
  shipType: string;
  className?: string;
  accentColor?: number;
}

interface PreviewStats {
  vertices: number;
  faces: number;
  role: string;
}

const DEFAULT_YAW = 0.62;
const DEFAULT_PITCH = 0.28;

export const ShipPreview: React.FC<ShipPreviewProps> = ({
  shipType,
  className = '',
  accentColor,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const turntableRef = useRef<THREE.Group | null>(null);
  const activeModelRef = useRef<THREE.Group | null>(null);
  const renderNowRef = useRef<(() => void) | null>(null);

  // Interactive pointer orbit state kept in refs to avoid React re-renders per frame
  const rotationRef = useRef({
    yaw: DEFAULT_YAW,
    pitch: DEFAULT_PITCH,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  const [stats, setStats] = useState<PreviewStats | null>(null);

  // 1. Mount a single persistent WebGLRenderer + RoomEnvironment + ResizeObserver.
  //    Fixes the initial blank-canvas bug when containers start at 0x0 on first mount.
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const initW = Math.max(container.clientWidth, 1);
    const initH = Math.max(container.clientHeight, 1);

    const camera = new THREE.PerspectiveCamera(34, initW / initH, 0.1, 100);
    camera.position.set(0, 0.35, 3.85);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;

    // Detect software WebGL (SwiftShader/llvmpipe) to keep rendering smooth without starving the main thread
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const glRenderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software|ANGLE.*Microsoft Basic/i.test(glRenderer);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Studio IBL environment so metallic faceted hulls gleam cleanly without external textures
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // 3-point tactical showcase lighting (warm key, cool hemisphere fill, cyan rim)
    const hemiLight = new THREE.HemisphereLight(0xbbe4ff, 0x162238, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.3);
    keyLight.position.set(4.5, 6.0, 5.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.45);
    rimLight.position.set(-5.0, 2.5, -4.5);
    scene.add(rimLight);

    // Subtle holographic turntable calibration ring under the vessel
    const ringGeo = new THREE.RingGeometry(1.18, 1.21, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
    });
    const turntableRing = new THREE.Mesh(ringGeo, ringMat);
    turntableRing.position.y = -0.82;
    scene.add(turntableRing);

    const turntable = new THREE.Group();
    scene.add(turntable);
    turntableRef.current = turntable;

    let lastW = initW;
    let lastH = initH;

    const syncViewportSize = (rawW?: number, rawH?: number) => {
      const w = Math.round(rawW ?? container.clientWidth);
      const h = Math.round(rawH ?? container.clientHeight);
      if (w <= 0 || h <= 0) return false;
      if (w !== lastW || h !== lastH) {
        lastW = w;
        lastH = h;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
      return true;
    };

    const renderSingleFrame = () => {
      syncViewportSize();
      renderer.render(scene, camera);
    };
    renderNowRef.current = renderSingleFrame;

    // ResizeObserver guarantees immediate recovery as soon as layout resolves non-zero bounds
    const resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (syncViewportSize(width, height)) {
          renderer.render(scene, camera);
        }
      }
    });
    resizeObserver.observe(container);

    // Animation loop with software-WebGL pacing guard
    let disposed = false;
    let rafId = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let lastTime = performance.now();

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const rot = rotationRef.current;
      if (!rot.dragging) {
        rot.yaw += dt * 0.55;
        rot.pitch += (DEFAULT_PITCH - rot.pitch) * Math.min(1, dt * 2.5);
      }

      turntable.rotation.y = rot.yaw;
      turntable.rotation.x = rot.pitch;
      turntableRing.rotation.z = -rot.yaw * 0.25;

      if (syncViewportSize()) {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        timerId = setTimeout(tick, 32);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    // Kick off immediately AND verify size on the next layout frame
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (timerId !== null) clearTimeout(timerId);
      resizeObserver.disconnect();
      renderNowRef.current = null;

      if (activeModelRef.current) {
        turntable.remove(activeModelRef.current);
        disposeObject3D(activeModelRef.current);
        activeModelRef.current = null;
      }

      ringGeo.dispose();
      ringMat.dispose();
      envTarget.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }

      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      turntableRef.current = null;
    };
  }, []);

  // 2. Swap only the 3D spacecraft model when `shipType` or `accentColor` changes.
  useEffect(() => {
    const turntable = turntableRef.current;
    const camera = cameraRef.current;
    if (!turntable || !camera) return;

    if (activeModelRef.current) {
      turntable.remove(activeModelRef.current);
      disposeObject3D(activeModelRef.current);
      activeModelRef.current = null;
    }

    const entry = getModelCatalogEntry(shipType);
    const { group, metrics } = createShipMesh(shipType, accentColor ?? entry.accentColor, {
      normalized: true,
      showcase: true,
      thrustersActive: entry.category === 'ship' && entry.thrusters !== 'none',
    });

    // Compute exact bounding sphere to frame every hull identically (~70% viewport fill)
    const box = new THREE.Box3().setFromObject(group);
    const sphere = new THREE.Sphere();
    box.getBoundingSphere(sphere);
    const radius = Math.max(sphere.radius, 0.75);

    const vFovRad = THREE.MathUtils.degToRad(camera.fov);
    const fitDistance = (radius / Math.sin(vFovRad / 2)) * 1.18;
    camera.position.set(0, radius * 0.24, fitDistance);
    camera.lookAt(0, 0, 0);

    turntable.add(group);
    activeModelRef.current = group;

    // Reset gentle 3/4 hero angle on vessel change
    rotationRef.current.yaw = DEFAULT_YAW;
    rotationRef.current.pitch = DEFAULT_PITCH;

    setStats({
      vertices: metrics?.vertexCount ?? 0,
      faces: metrics?.faceCount ?? 0,
      role: entry.roleClass || entry.category,
    });

    renderNowRef.current?.();
  }, [shipType, accentColor]);

  // Interactive pointer drag-to-orbit handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    rotationRef.current.dragging = true;
    rotationRef.current.lastX = e.clientX;
    rotationRef.current.lastY = e.clientY;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rot = rotationRef.current;
    if (!rot.dragging) return;
    const dx = e.clientX - rot.lastX;
    const dy = e.clientY - rot.lastY;
    rot.lastX = e.clientX;
    rot.lastY = e.clientY;

    rot.yaw += dx * 0.012;
    rot.pitch = THREE.MathUtils.clamp(rot.pitch + dy * 0.01, -1.15, 1.15);
    renderNowRef.current?.();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    rotationRef.current.dragging = false;
  };

  return (
    <div
      className={`relative select-none cursor-grab active:cursor-grabbing ${className}`}
      style={{
        background:
          'radial-gradient(circle at 50% 42%, rgba(14, 116, 144, 0.22) 0%, rgba(7, 14, 28, 0.85) 62%, rgba(2, 6, 16, 0.98) 100%)',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      title="Drag to rotate spacecraft"
    >
      <div ref={mountRef} className="w-full h-full" />

      {/* Minimal corner geometry telemetry overlay (no backdrop-blur over WebGL) */}
      {stats && (
        <div className="pointer-events-none absolute bottom-1.5 left-2 right-2 flex items-center justify-between text-[10px] font-mono text-cyan-300/75">
          <span>
            {stats.vertices}V • {stats.faces}F
          </span>
          <span className="text-slate-400/80">Drag to inspect</span>
        </div>
      )}
    </div>
  );
};
