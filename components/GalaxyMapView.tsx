import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Ship, StarSystem, Mission } from '../types';
import {
  GALAXY_WIDTH,
  GALAXY_HEIGHT,
  GALAXY_NAMES,
  TOTAL_GALAXIES,
  LY_TO_CHART_UNITS,
  getDistanceLY,
} from '../services/galaxyService';
import { tradeRouteGenerator } from '../src/game/procedural/TradeRouteGenerator';
import { planetStationGenerator } from '../src/game/procedural/PlanetStationGenerator';
import { commanderService } from '../services/commanderService';
import { getShipEquipmentCapabilities } from '../services/stationService';
import { settingsService } from '../services/settingsService';
import { ShipStatusPanel } from './ShipStatusPanel';
import { audioService } from '../services/audioService';

interface GalaxyMapViewProps {
  galaxy: StarSystem[];
  galaxyIndex: number;
  currentSystem: StarSystem;
  selectedSystem: StarSystem | null;
  ship: Ship;
  activeMission: Mission | null;
  onSelectSystem: (system: StarSystem) => void;
  onJump: (targetSystem: StarSystem) => void;
  onEnterSystem: () => void;
  onGalacticJump?: (targetGalaxyIndex: number) => void;
}

const ECONOMY_COLOR: Record<StarSystem['economy'], string> = {
  Agricultural: '#4ade80',
  Industrial: '#fb923c',
  Mining: '#facc15',
  'High-Tech': '#38bdf8',
  Refinery: '#f472b6',
  Tourism: '#c084fc',
};

const GalaxyMapView: React.FC<GalaxyMapViewProps> = ({
  galaxy,
  galaxyIndex,
  currentSystem,
  selectedSystem,
  ship,
  activeMission,
  onSelectSystem,
  onJump,
  onEnterSystem,
  onGalacticJump,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [economyFilter, setEconomyFilter] = useState<string>('ALL');
  const [govFilter, setGovFilter] = useState<string>('ALL');
  const [showRoutes, setShowRoutes] = useState<boolean>(settingsService.getSettings().showTradeRoutes);
  // Start zoomed into the Short Range Chart around currentSystem (like classic Elite's local chart!)
  const [zoom, setZoom] = useState<number>(3.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({
    x: currentSystem.x,
    y: currentSystem.y,
  });
  const [galacticTargetIdx, setGalacticTargetIdx] = useState<number>((galaxyIndex + 1) % TOTAL_GALAXIES);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  // Re-center whenever the player arrives in a new system or switches galaxy
  useEffect(() => {
    setPan({ x: currentSystem.x, y: currentSystem.y });
  }, [currentSystem.id, galaxyIndex]);

  const capabilities = useMemo(() => getShipEquipmentCapabilities(ship), [ship]);
  const commander = commanderService.getCommander();

  const tradeRoutes = useMemo(
    () => tradeRouteGenerator.generateGalaxyTradeRoutes(galaxy, galaxyIndex),
    [galaxy, galaxyIndex]
  );

  const systemById = useMemo(() => {
    const map = new Map<number, StarSystem>();
    galaxy.forEach(s => map.set(s.id, s));
    return map;
  }, [galaxy]);

  const filteredIds = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const set = new Set<number>();
    for (const s of galaxy) {
      if (economyFilter !== 'ALL' && s.economy !== economyFilter) continue;
      if (govFilter !== 'ALL' && s.government !== govFilter) continue;
      if (q && !s.name.toLowerCase().includes(q)) continue;
      set.add(s.id);
    }
    return set;
  }, [galaxy, searchTerm, economyFilter, govFilter]);

  const searchMatches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [];
    return galaxy.filter(s => s.name.toLowerCase().includes(q)).slice(0, 6);
  }, [galaxy, searchTerm]);

  const inspectedSystem = selectedSystem || currentSystem;
  const inspectedProfile = useMemo(
    () => planetStationGenerator.getSystemProfile(inspectedSystem),
    [inspectedSystem]
  );

  const distanceLY = useMemo(
    () => getDistanceLY(currentSystem, inspectedSystem),
    [currentSystem, inspectedSystem]
  );

  const canJump = inspectedSystem.id !== currentSystem.id && ship.fuel >= distanceLY;
  const inMaxFuelRange = inspectedSystem.id !== currentSystem.id && ship.maxFuel >= distanceLY;

  const viewW = GALAXY_WIDTH / zoom;
  const viewH = GALAXY_HEIGHT / zoom;
  // Allow generous margin so edge systems like Lave (x=20, y=86.5) center comfortably on screen
  const viewX = Math.max(-28, Math.min(GALAXY_WIDTH - viewW + 28, pan.x - viewW / 2));
  const viewY = Math.max(-20, Math.min(GALAXY_HEIGHT - viewH + 20, pan.y - viewH / 2));

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragRef.current.active || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = viewW / Math.max(1, rect.width);
    const scaleY = viewH / Math.max(1, rect.height);
    const dx = (e.clientX - dragRef.current.startX) * scaleX;
    const dy = (e.clientY - dragRef.current.startY) * scaleY;
    setPan({
      x: Math.max(-10, Math.min(GALAXY_WIDTH + 10, dragRef.current.origX - dx)),
      y: Math.max(-10, Math.min(GALAXY_HEIGHT + 10, dragRef.current.origY - dy)),
    });
  };

  const handleMouseUp = () => {
    dragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    const delta = e.deltaY < 0 ? 0.45 : -0.45;
    setZoom(z => Math.max(0.95, Math.min(6.0, Number((z + delta).toFixed(2)))));
  };

  const centerOnSystem = (s: StarSystem) => {
    setPan({ x: s.x, y: s.y });
    onSelectSystem(s);
  };

  const missionTargetId =
    activeMission?.destinationSystemId ??
    (activeMission?.type === 'Bounty' || activeMission?.type === 'Assassination'
      ? activeMission.systemId
      : undefined);

  const fuelRadiusChart = ship.fuel * LY_TO_CHART_UNITS;
  const maxFuelRadiusChart = ship.maxFuel * LY_TO_CHART_UNITS;

  return (
    <main className="grid flex-grow grid-cols-1 gap-4 p-4 min-h-0 lg:grid-cols-[1fr_360px]">
      {/* Star Chart Canvas Panel */}
      <section className="bg-black/70 rounded-lg border border-cyan-400/25 flex flex-col min-h-0 overflow-hidden">
        {/* Top Navigation & Filter Bar */}
        <div className="p-3 border-b border-cyan-400/20 bg-slate-950/70 flex flex-wrap items-center gap-2 justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-orbitron text-sm text-cyan-300 mr-1">
              {GALAXY_NAMES[galaxyIndex] || `Galaxy ${galaxyIndex + 1}`}
            </span>
            <div className="relative">
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search star (e.g. Diso)..."
                className="bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-xs font-mono text-white placeholder-slate-500 w-44 focus:outline-none focus:border-cyan-400"
              />
              {searchMatches.length > 0 && (
                <div className="absolute left-0 top-full mt-1 w-52 bg-slate-900 border border-cyan-500/40 rounded shadow-xl z-30">
                  {searchMatches.map(m => (
                    <button
                      key={m.id}
                      onClick={() => {
                        audioService.playUIClick();
                        centerOnSystem(m);
                        setSearchTerm('');
                      }}
                      className="w-full text-left px-2.5 py-1.5 text-xs font-mono text-cyan-200 hover:bg-cyan-950 flex justify-between"
                    >
                      <span>{m.name}</span>
                      <span className="text-slate-400">{getDistanceLY(currentSystem, m).toFixed(1)} LY</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <select
              value={economyFilter}
              onChange={e => setEconomyFilter(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-200"
            >
              <option value="ALL">All Economies</option>
              <option value="Agricultural">Agricultural</option>
              <option value="Industrial">Industrial</option>
              <option value="Mining">Mining</option>
              <option value="High-Tech">High-Tech</option>
              <option value="Refinery">Refinery</option>
              <option value="Tourism">Tourism</option>
            </select>

            <select
              value={govFilter}
              onChange={e => setGovFilter(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-200"
            >
              <option value="ALL">All Govs</option>
              <option value="Democracy">Democracy</option>
              <option value="Alliance">Alliance</option>
              <option value="Corporate">Corporate</option>
              <option value="Feudal">Feudal</option>
              <option value="Anarchy">Anarchy</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-xs">
            <button
              onClick={() => {
                audioService.playUIClick();
                setZoom(3.2);
                setPan({ x: currentSystem.x, y: currentSystem.y });
              }}
              className={`px-2 py-1 rounded border transition ${
                zoom >= 2.2
                  ? 'bg-cyan-950 border-cyan-400/60 text-cyan-200'
                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
              }`}
              title="Short-Range Chart"
            >
              Local
            </button>
            <button
              onClick={() => {
                audioService.playUIClick();
                setZoom(1.0);
                setPan({ x: GALAXY_WIDTH / 2, y: GALAXY_HEIGHT / 2 });
              }}
              className={`px-2 py-1 rounded border transition ${
                zoom <= 1.2
                  ? 'bg-cyan-950 border-cyan-400/60 text-cyan-200'
                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
              }`}
              title="Full Galactic Chart"
            >
              Galaxy
            </button>
            <button
              onClick={() => {
                audioService.playUIClick();
                setShowRoutes(r => !r);
              }}
              className={`px-2 py-1 rounded border transition ${
                showRoutes
                  ? 'bg-emerald-950/70 border-emerald-400/50 text-emerald-300'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
            >
              Routes {showRoutes ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={() => setZoom(z => Math.min(6.0, Number((z + 0.6).toFixed(2))))}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-200"
              title="Zoom In"
            >
              +
            </button>
            <button
              onClick={() => setZoom(z => Math.max(0.95, Number((z - 0.6).toFixed(2))))}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-200"
              title="Zoom Out"
            >
              -
            </button>
          </div>
        </div>

        {/* Interactive Authentic 2:1 Elite Star Chart */}
        <div className="relative flex-grow min-h-[360px] bg-slate-950 overflow-hidden select-none">
          <svg
            ref={svgRef}
            viewBox={`${viewX} ${viewY} ${viewW} ${viewH}`}
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-full cursor-grab active:cursor-grabbing"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onWheel={handleWheel}
          >
            {/* Subtle Sector Grid (16 chart units = 6.4 LY per cell) */}
            <defs>
              <pattern id="eliteGrid" width="16" height="16" patternUnits="userSpaceOnUse">
                <path d="M 16 0 L 0 0 0 16" fill="none" stroke="rgba(34,211,238,0.08)" strokeWidth={0.4 / zoom} />
              </pattern>
            </defs>
            <rect
              x="0"
              y="0"
              width={GALAXY_WIDTH}
              height={GALAXY_HEIGHT}
              fill="url(#eliteGrid)"
              stroke="rgba(34,211,238,0.22)"
              strokeWidth={0.8 / zoom}
            />

            {/* Max Tank Jump Range Circle */}
            <circle
              cx={currentSystem.x}
              cy={currentSystem.y}
              r={maxFuelRadiusChart}
              fill="none"
              stroke="rgba(148, 163, 184, 0.28)"
              strokeDasharray={`${2.2 / zoom} ${2.2 / zoom}`}
              strokeWidth={0.6 / zoom}
            />

            {/* Current Fuel Jump Range Circle */}
            <circle
              cx={currentSystem.x}
              cy={currentSystem.y}
              r={fuelRadiusChart}
              fill="rgba(34, 211, 238, 0.05)"
              stroke="rgba(34, 211, 238, 0.65)"
              strokeWidth={0.8 / zoom}
            />

            {/* Trade Routes Overlay */}
            {showRoutes &&
              tradeRoutes.map(route => {
                const a = systemById.get(route.startSystemId);
                const b = systemById.get(route.endSystemId);
                if (!a || !b) return null;
                const touchesFocus =
                  a.id === currentSystem.id ||
                  b.id === currentSystem.id ||
                  a.id === inspectedSystem.id ||
                  b.id === inspectedSystem.id;
                const stroke =
                  route.type === 'Smuggler Route'
                    ? 'rgba(245, 158, 11, 0.42)'
                    : touchesFocus
                    ? 'rgba(52, 211, 153, 0.65)'
                    : 'rgba(56, 189, 248, 0.16)';
                return (
                  <line
                    key={route.id}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={stroke}
                    strokeWidth={(touchesFocus ? 0.9 : 0.45) / zoom}
                  />
                );
              })}

            {/* Jump Vector Line from Current to Selected */}
            {inspectedSystem.id !== currentSystem.id && (
              <line
                x1={currentSystem.x}
                y1={currentSystem.y}
                x2={inspectedSystem.x}
                y2={inspectedSystem.y}
                stroke={canJump ? '#34d399' : '#f87171'}
                strokeDasharray={`${2.4 / zoom} ${1.6 / zoom}`}
                strokeWidth={1.0 / zoom}
              />
            )}

            {/* Star Systems */}
            {galaxy.map(sys => {
              const isCurrent = sys.id === currentSystem.id;
              const isSelected = sys.id === inspectedSystem.id;
              const isMissionDest = missionTargetId === sys.id;
              const isVisited = commander.visitedSystems.includes(`${galaxyIndex}:${sys.id}`);
              const matchesFilter = filteredIds.has(sys.id);
              const color = ECONOMY_COLOR[sys.economy] || '#e2e8f0';
              const radius = (isCurrent ? 2.2 : isSelected ? 1.9 : 1.25) / Math.sqrt(zoom);

              return (
                <g
                  key={sys.id}
                  onClick={e => {
                    e.stopPropagation();
                    audioService.playUIClick();
                    onSelectSystem(sys);
                  }}
                  style={{ cursor: 'pointer', opacity: matchesFilter ? 1 : 0.15 }}
                >
                  {/* Generous invisible hit area for effortless clicking */}
                  <circle cx={sys.x} cy={sys.y} r={Math.max(3.5 / zoom, radius + 1.5 / zoom)} fill="transparent" />

                  {isVisited && !isCurrent && (
                    <circle
                      cx={sys.x}
                      cy={sys.y}
                      r={radius + 1.4 / zoom}
                      fill="none"
                      stroke="rgba(34,211,238,0.5)"
                      strokeWidth={0.45 / zoom}
                    />
                  )}
                  {isMissionDest && (
                    <circle
                      cx={sys.x}
                      cy={sys.y}
                      r={radius + 3.2 / zoom}
                      fill="none"
                      stroke="#facc15"
                      strokeDasharray={`${1.6 / zoom} ${1.2 / zoom}`}
                      strokeWidth={0.85 / zoom}
                    />
                  )}
                  {isCurrent && (
                    <circle
                      cx={sys.x}
                      cy={sys.y}
                      r={radius + 2.6 / zoom}
                      fill="none"
                      stroke="#22d3ee"
                      strokeWidth={0.85 / zoom}
                    />
                  )}
                  {isSelected && !isCurrent && (
                    <circle
                      cx={sys.x}
                      cy={sys.y}
                      r={radius + 2.4 / zoom}
                      fill="none"
                      stroke="#fb923c"
                      strokeWidth={0.85 / zoom}
                    />
                  )}
                  <circle cx={sys.x} cy={sys.y} r={radius} fill={isCurrent ? '#22d3ee' : color} />
                  {(zoom >= 1.8 || isCurrent || isSelected || isMissionDest) && matchesFilter && (
                    <text
                      x={sys.x + radius + 1.6 / zoom}
                      y={sys.y + 1.4 / zoom}
                      fill={isCurrent ? '#67e8f9' : isMissionDest ? '#fde047' : '#e2e8f0'}
                      fontSize={4.8 / zoom}
                      fontFamily="monospace"
                    >
                      {sys.name}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Compact Legend Overlay */}
          <div className="absolute bottom-2 left-2 bg-slate-950/85 border border-slate-700/80 rounded px-2.5 py-1.5 flex flex-wrap gap-3 text-[10px] font-mono text-slate-300 pointer-events-none">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-cyan-400 inline-block" /> Current
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-green-400 inline-block" /> Agri
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-orange-400 inline-block" /> Ind
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" /> High-Tech
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-yellow-400 inline-block" /> Mining / Mission
            </span>
            <span className="text-slate-400">Authentic Elite Chart • Drag to pan • Wheel to zoom</span>
          </div>
        </div>

        {/* Galactic Hyperdrive Bar */}
        {onGalacticJump && (
          <div className="p-2.5 border-t border-cyan-400/20 bg-slate-950/80 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <div className="flex items-center gap-2">
              <span className="text-purple-300 font-orbitron">GALACTIC HYPERDRIVE:</span>
              {capabilities.galacticJump ? (
                <span className="text-emerald-300">2A DRIVE ONLINE (Single-Use — Consumed on Jump)</span>
              ) : (
                <span className="text-slate-500">Equip 2A Galactic Hyperdrive in Outfitting (TL 10+) to jump galaxies</span>
              )}
            </div>
            {capabilities.galacticJump && (
              <div className="flex items-center gap-2">
                <select
                  value={galacticTargetIdx}
                  onChange={e => setGalacticTargetIdx(Number(e.target.value))}
                  className="bg-slate-900 border border-purple-500/40 rounded px-2 py-1 text-purple-200"
                >
                  {GALAXY_NAMES.map((name, idx) => (
                    <option key={name} value={idx} disabled={idx === galaxyIndex}>
                      {name}
                    </option>
                  ))}
                </select>
                <button
                  disabled={galacticTargetIdx === galaxyIndex}
                  onClick={() => {
                    audioService.playJumpSound();
                    onGalacticJump(galacticTargetIdx);
                  }}
                  className="bg-purple-600 hover:bg-purple-500 disabled:bg-slate-700 text-white font-bold px-3 py-1 rounded transition"
                >
                  Engage Galactic Jump
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Right Column: Jump Computer & Ship Status */}
      <aside className="space-y-4 flex flex-col min-h-0 overflow-y-auto">
        <div className="bg-slate-900/80 border border-cyan-400/25 rounded-lg p-4 space-y-3">
          <div className="flex justify-between items-start border-b border-slate-700 pb-2">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-orange-300">
                {inspectedSystem.id === currentSystem.id ? 'Current Location' : 'Astrogation Target'}
              </p>
              <h3 className="font-orbitron text-xl text-cyan-200">{inspectedSystem.name}</h3>
            </div>
            <div className="text-right font-mono text-[11px]">
              <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-600 text-slate-300 block">
                TL {inspectedSystem.techLevel}
              </span>
              <span className="text-slate-500 block mt-1">
                ({inspectedSystem.x}, {Math.round(inspectedSystem.y * 2)})
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">{inspectedSystem.description}</p>

          <div className="grid grid-cols-2 gap-2 text-xs font-mono bg-black/35 p-2.5 rounded border border-slate-800">
            <div>
              <span className="text-slate-500 block">ECONOMY</span>
              <span className="text-cyan-200">{inspectedSystem.economy}</span>
            </div>
            <div>
              <span className="text-slate-500 block">GOVERNMENT</span>
              <span className={inspectedSystem.government === 'Anarchy' ? 'text-red-400' : 'text-cyan-200'}>
                {inspectedSystem.government}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">SECURITY</span>
              <span className="text-emerald-300">{inspectedProfile.primaryStation.securityLevel}%</span>
            </div>
            <div>
              <span className="text-slate-500 block">POPULATION</span>
              <span className="text-slate-200">
                {(inspectedSystem.population / 1000000).toFixed(1)}B
              </span>
            </div>
            <div className="col-span-2">
              <span className="text-slate-500 block">STARPORT</span>
              <span className="text-orange-200">
                {inspectedProfile.primaryStation.name} ({inspectedProfile.planets.length} planets)
              </span>
            </div>
          </div>

          {/* Jump Telemetry */}
          {inspectedSystem.id !== currentSystem.id ? (
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-slate-400">Hyperspace Distance:</span>
                <span className={canJump ? 'text-emerald-300 font-bold' : 'text-red-400 font-bold'}>
                  {distanceLY.toFixed(1)} LY
                </span>
              </div>
              <div className="flex justify-between text-xs font-mono">
                <span className="text-slate-400">Available Fuel:</span>
                <span className="text-cyan-300">
                  {ship.fuel.toFixed(1)} / {ship.maxFuel.toFixed(1)} LY
                </span>
              </div>
              {!canJump && (
                <p className="text-[11px] font-mono text-amber-300 bg-amber-950/40 border border-amber-500/30 rounded px-2.5 py-1.5">
                  {inMaxFuelRange
                    ? 'Insufficient fuel in tank. Refuel at station or scoop near the star.'
                    : 'Beyond single-jump range. Plot an intermediate waypoint or install a 3B Long-Range FSD.'}
                </p>
              )}
              <button
                disabled={!canJump}
                onClick={() => {
                  audioService.playJumpSound();
                  onJump(inspectedSystem);
                }}
                className="w-full bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-700 disabled:cursor-not-allowed text-white font-orbitron font-bold py-2.5 px-4 rounded transition"
              >
                Engage Hyperspace ({distanceLY.toFixed(1)} LY)
              </button>
            </div>
          ) : (
            <button
              onClick={() => {
                audioService.playUIClick();
                onEnterSystem();
              }}
              className="w-full bg-orange-600 hover:bg-orange-500 text-white font-orbitron font-bold py-2.5 px-4 rounded transition"
            >
              Return to {currentSystem.name} Flight Space
            </button>
          )}
        </div>

        <ShipStatusPanel ship={ship} activeMission={activeMission} />
      </aside>
    </main>
  );
};

export default GalaxyMapView;
