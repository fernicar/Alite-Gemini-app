import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import {
  Ship,
  StarSystem,
  NPC,
  Salvage,
  Mission,
  Projectile,
  VisualEffect,
  Celestial,
} from './types';
import { getGalaxy, getDistanceLY, GALAXY_NAMES } from './services/galaxyService';
import SystemView from './components/SystemView';
import DockedView from './components/DockedView';
import MarketplaceView from './components/MarketplaceView';
import ShipyardView from './components/ShipyardView';
import OutfittingView from './components/OutfittingView';
import MissionBoardView from './components/MissionBoardView';
import GalaxyMapView from './components/GalaxyMapView';
import CommsView from './components/CommsView';
import CommanderView from './components/CommanderView';
import SettingsModal from './components/SettingsModal';
import HelpModal from './components/HelpModal';
import { HyperspaceView } from './components/HyperspaceView';
import { StartScreen } from './components/StartScreen';
import { audioService } from './services/audioService';
import { playerShipService } from './services/playerShipService';
import { physicsService3D } from './services/physicsService3D';
import { playerController3D, FlightControlMode } from './services/playerController3D';
import { effectsService } from './services/effectsService';
import { aiService } from './services/aiService';
import { weaponService } from './services/WeaponService';
import { damageService } from './services/DamageService';
import { salvageService } from './services/SalvageService';
import { missionService } from './services/missionService';
import { persistenceService } from './services/persistenceService';
import { commanderService, CommanderEventNotice } from './services/commanderService';
import { getShipEquipmentCapabilities } from './services/stationService';
import { shipyardService } from './services/shipyardService';
import { ledgerService } from './services/ledgerService';
import { getCommodityByName } from './data/commodities';
import { Modal } from './components/Modal';
import * as CANNON from 'cannon-es';
import * as THREE from 'three';

const INITIAL_GALAXY = getGalaxy(0);
const initialSystem = INITIAL_GALAXY.find(s => s.name === 'Lave') || INITIAL_GALAXY[0];

type View =
  | 'START'
  | 'GALAXY'
  | 'SYSTEM'
  | 'DOCKED'
  | 'MARKETPLACE'
  | 'SHIPYARD'
  | 'OUTFITTING'
  | 'MISSION_BOARD'
  | 'COMMS'
  | 'COMMANDER'
  | 'GAME_OVER'
  | 'HYPERSPACE';

export type NpcEntity = { data: NPC; body: CANNON.Body };
export type CelestialEntity = { data: Celestial; body: CANNON.Body };
export type Target =
  | { type: 'npc'; entity: NpcEntity }
  | { type: 'celestial'; entity: CelestialEntity }
  | null;

interface ModalConfig {
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel?: () => void;
  isConfirm?: boolean;
}

interface HeaderProps {
  view: View;
  currentSystem: StarSystem;
  galaxyIndex: number;
  commanderName: string;
  combatRating: string;
  credits: number;
  onOpenGalaxy: () => void;
  onOpenCommander: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
}

const Header: React.FC<HeaderProps> = ({
  view,
  currentSystem,
  galaxyIndex,
  commanderName,
  combatRating,
  credits,
  onOpenGalaxy,
  onOpenCommander,
  onOpenSettings,
  onOpenHelp,
}) => (
  <header className="col-span-full bg-slate-950/85 backdrop-blur-sm border-b border-cyan-400/20 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-lg shadow-cyan-500/10 z-30">
    <div className="flex items-center gap-4">
      <h1 className="text-xl font-orbitron text-cyan-300 tracking-[0.25em] uppercase">ALITE</h1>
      <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-slate-400 border-l border-slate-700 pl-3">
        <span className="text-orange-300">{currentSystem.name}</span>
        <span>•</span>
        <span>{GALAXY_NAMES[galaxyIndex]?.split('—')[0]?.trim() || `Galaxy ${galaxyIndex + 1}`}</span>
      </div>
    </div>

    <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
      <span className="hidden md:inline text-slate-300 mr-1">
        {commanderName}{' '}
        <span className="text-cyan-300 font-bold">[{combatRating}]</span>
      </span>
      <span className="text-yellow-300 font-bold bg-slate-900/90 border border-slate-700 px-2.5 py-1 rounded">
        {credits.toLocaleString()} ©
      </span>

      {view !== 'HYPERSPACE' && view !== 'GAME_OVER' && (
        <>
          <button
            onClick={() => {
              audioService.playUIClick();
              onOpenGalaxy();
            }}
            className={`px-2.5 py-1 rounded border transition ${
              view === 'GALAXY'
                ? 'bg-cyan-600 border-cyan-400 text-white'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-cyan-200'
            }`}
          >
            Galaxy
          </button>
          <button
            onClick={() => {
              audioService.playUIClick();
              onOpenCommander();
            }}
            className={`px-2.5 py-1 rounded border transition ${
              view === 'COMMANDER'
                ? 'bg-indigo-600 border-indigo-400 text-white'
                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-indigo-200'
            }`}
          >
            Commander
          </button>
          <button
            onClick={() => {
              audioService.playUIClick();
              onOpenSettings();
            }}
            className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 transition"
          >
            Settings
          </button>
          <button
            onClick={() => {
              audioService.playUIClick();
              onOpenHelp();
            }}
            className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-orange-200 transition"
          >
            Manual
          </button>
        </>
      )}
    </div>
  </header>
);

const App: React.FC = () => {
  const [view, setView] = useState<View>('START');
  const [returnView, setReturnView] = useState<View>('DOCKED');
  const [showSettings, setShowSettings] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const [galaxyIndex, setGalaxyIndex] = useState<number>(0);
  const galaxy = useMemo(() => getGalaxy(galaxyIndex), [galaxyIndex]);

  const [systemEntryMode, setSystemEntryMode] = useState<'JUMP' | 'UNDOCK'>('UNDOCK');
  const [currentSystem, setCurrentSystem] = useState<StarSystem>(initialSystem);
  const [selectedSystem, setSelectedSystem] = useState<StarSystem>(initialSystem);
  const [pendingGalaxyJump, setPendingGalaxyJump] = useState<{ galaxyIndex: number; system: StarSystem } | null>(null);

  const [activeMission, setActiveMission] = useState<Mission | null>(null);
  const [commander, setCommander] = useState(() => commanderService.getCommander());
  const [latestNotice, setLatestNotice] = useState<CommanderEventNotice | null>(null);

  const pressedKeys = useRef(new Set<string>());
  const [missileStatus, setMissileStatus] = useState<'unarmed' | 'armed' | 'locked'>('unarmed');
  const [flightMode, setFlightMode] = useState<FlightControlMode>(() => playerController3D.getMode());
  const [cameraMode, setCameraMode] = useState<'COCKPIT' | 'CHASE'>('COCKPIT');
  const [isCloaked, setIsCloaked] = useState<boolean>(() => playerShipService.isCloaked());
  const [isEcmActive, setIsEcmActive] = useState<boolean>(false);
  const [hasIncomingMissile, setHasIncomingMissile] = useState<boolean>(false);
  const ecmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const escapeTriggeredRef = useRef<boolean>(false);

  const [npcs, setNpcs] = useState<NpcEntity[]>([]);
  const npcsRef = useRef<NpcEntity[]>([]);
  useEffect(() => {
    npcsRef.current = npcs;
  }, [npcs]);
  const [celestials, setCelestials] = useState<CelestialEntity[]>([]);
  const [target, setTarget] = useState<Target>(null);
  const [canDock, setCanDock] = useState(false);
  const [isFuelScooping, setIsFuelScooping] = useState(false);
  const [projectiles, setProjectiles] = useState<Projectile[]>([]);
  const [visualEffects, setVisualEffects] = useState<VisualEffect[]>([]);
  const [salvage, setSalvage] = useState<Salvage[]>([]);
  const [scoopableSalvage, setScoopableSalvage] = useState<Salvage | null>(null);

  const [modalConfig, setModalConfig] = useState<ModalConfig>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const celestialsRef = useRef<CelestialEntity[]>([]);
  useEffect(() => {
    celestialsRef.current = celestials;
  }, [celestials]);
  const salvageRef = useRef<Salvage[]>([]);
  useEffect(() => {
    salvageRef.current = salvage;
  }, [salvage]);
  const cameraDirectionRef = useRef(new THREE.Vector3(0, 0, -1));
  const lastNoticeIdRef = useRef<string>('');

  const [ship, setShip] = useState(() => playerShipService.getShip());
  const equipmentCaps = useMemo(() => getShipEquipmentCapabilities(ship), [ship]);
  const equipmentCapsRef = useRef(equipmentCaps);
  useEffect(() => {
    equipmentCapsRef.current = equipmentCaps;
  }, [equipmentCaps]);

  const targetables = useMemo(() => npcs.map(n => ({ type: 'npc' as const, entity: n })), [npcs]);

  const handleTargetNext = useCallback(() => {
    if (targetables.length === 0) return;
    const currentIndex =
      target?.type === 'npc'
        ? targetables.findIndex(t => t.entity.data.id === target.entity.data.id)
        : -1;
    const nextIndex = (currentIndex + 1) % targetables.length;
    setTarget(targetables[nextIndex]);
    audioService.playTargetCycleSound();
  }, [targetables, target]);

  const [shipBody, setShipBody] = useState<CANNON.Body | null>(null);
  const shipBodyRef = useRef<CANNON.Body | null>(null);
  useEffect(() => {
    shipBodyRef.current = shipBody;
  }, [shipBody]);

  // Sync dynamic space / station / hyperspace ambience with active view
  useEffect(() => {
    if (view === 'SYSTEM') {
      audioService.setAmbienceMode('space');
      escapeTriggeredRef.current = false;
    } else if (view === 'HYPERSPACE') {
      audioService.setAmbienceMode('hyperspace');
      playerShipService.setCloaked(false);
    } else if (view === 'START' || view === 'GAME_OVER') {
      audioService.setAmbienceMode('none');
      playerShipService.setCloaked(false);
    } else {
      audioService.setAmbienceMode('docked');
      playerShipService.setCloaked(false);
    }
  }, [view]);

  // Global Ship & Commander Subscriptions
  useEffect(() => {
    const unsubShip = playerShipService.subscribe(() => {
      setShip(playerShipService.getShip());
      const cloakedNow = playerShipService.isCloaked();
      setIsCloaked(cloakedNow);
      physicsService3D.setPlayerCloaked(cloakedNow);
    });
    const unsubCommander = commanderService.subscribe(() => {
      setCommander({ ...commanderService.getCommander() });
      const notices = commanderService.getRecentNotices();
      if (notices[0] && notices[0].id !== lastNoticeIdRef.current) {
        lastNoticeIdRef.current = notices[0].id;
        setLatestNotice(notices[0]);
        if (notices[0].kind === 'promotion' || notices[0].kind === 'achievement') {
          audioService.playRankUpSound();
        }
      }
    });
    const unsubFlightMode = playerController3D.subscribe(() => {
      setFlightMode(playerController3D.getMode());
    });
    return () => {
      unsubShip();
      unsubCommander();
      unsubFlightMode();
    };
  }, []);

  // Auto-dismiss HUD notice after 4.5s
  useEffect(() => {
    if (!latestNotice) return;
    const timer = setTimeout(() => setLatestNotice(null), 4500);
    return () => clearTimeout(timer);
  }, [latestNotice]);

  useEffect(() => {
    damageService.setCurrentSystemId(currentSystem.id, currentSystem.name);
    commanderService.recordSystemVisit(currentSystem.galaxyIndex ?? galaxyIndex, currentSystem.id);

    const unsubMission = missionService.subscribe(() => {
      setActiveMission(missionService.getActiveMission());
    });

    if (view !== 'START' && view !== 'HYPERSPACE' && view !== 'GAME_OVER') {
      persistenceService.save(playerShipService.getShip(), currentSystem);
    }

    return unsubMission;
  }, [currentSystem, galaxyIndex, view]);

  // 3D System Flight Lifecycle
  useEffect(() => {
    if (view !== 'SYSTEM') {
      setIsFuelScooping(false);
      setHasIncomingMissile(false);
      setIsEcmActive(false);
      return;
    }

    const unsubPhysics3D = physicsService3D.subscribe(() => {
      setProjectiles(physicsService3D.getProjectiles());
    });
    const unsubEffects = effectsService.subscribe(() => {
      setVisualEffects([...effectsService.getEffects()]);
    });
    const unsubSalvage = salvageService.subscribe(() => {
      setSalvage([...salvageService.getSalvage()]);
    });

    const unsubCollision = physicsService3D.onCollision(({ projectile, target }) => {
      damageService.processCollision(projectile, target);
    });

    const unsubDestruction = damageService.onTargetDestroyed(result => {
      setTarget(currentTarget => {
        if (currentTarget?.entity.data.id === result.targetId) {
          return null;
        }
        return currentTarget;
      });
    });

    const handleAiUpdate = () => {
      const aiNpcsData = aiService.getNpcs();
      const currentNpcEntities = npcsRef.current;
      const currentNpcMap = new Map<string, NpcEntity>(
        currentNpcEntities.map(e => [e.data.id, e])
      );

      const newEntities = aiNpcsData
        .map(npcData => {
          if (currentNpcMap.has(npcData.id)) {
            const existingEntity = currentNpcMap.get(npcData.id)!;
            if (existingEntity.body) {
              (existingEntity.body as any).userData.data = npcData;
            }
            return { ...existingEntity, data: npcData };
          } else {
            const body = physicsService3D.getNpcBody(npcData.id);
            return body ? { data: npcData, body } : null;
          }
        })
        .filter((e): e is NpcEntity => e !== null);

      setTarget(currentTarget => {
        if (!currentTarget || currentTarget.type !== 'npc') return currentTarget;
        const updatedEntity = newEntities.find(e => e.data.id === currentTarget.entity.data.id);
        return updatedEntity ? { ...currentTarget, entity: updatedEntity } : currentTarget;
      });

      setNpcs(newEntities);
    };

    const unsubAi = aiService.subscribe(handleAiUpdate);

    // 3D Star System Layout (authentic Elite/Alite orbital geometry):
    // Jump arrival at (0,0,0) facing -Z -> Station at (0,0,-3400) with its docking bay
    // facing -Z directly toward the Planet at (0,0,-6100) (1,100m orbital corridor between them).
    const stationPos = { x: 0, y: 0, z: -3400 };
    const initialCelestials: Celestial[] = [
      { id: 'sun-1', type: 'Star', name: `${currentSystem.name} Prime`, position: { x: 8500, y: 2400, z: -11000 }, radius: 2000 },
      { id: 'planet-1', type: 'Planet', name: `${currentSystem.name} I`, position: { x: 0, y: 0, z: -6100 }, radius: 1500 },
      { id: 'station-1', type: 'Station', name: currentSystem.stationName || `${currentSystem.name} Station`, position: stationPos, radius: 120 },
    ];

    const currentShip = playerShipService.getShip();
    const initialYawRad = 0;

    if (systemEntryMode === 'UNDOCK') {
      currentShip.position = {
        x: stationPos.x,
        y: stationPos.y,
        z: stationPos.z - 250,
      };
      currentShip.velocity = { x: 0, y: 0, z: -58 };
    } else {
      currentShip.position = { x: 0, y: 0, z: 0 };
      currentShip.velocity = { x: 0, y: 0, z: -48 };
    }

    physicsService3D.initializeShip(currentShip, initialYawRad);
    playerController3D.setMode('COMBAT');
    playerController3D.setThrottle(0.22);
    setShipBody(physicsService3D.getShipBody());
    playerShipService.setShip(currentShip);

    const celestialEntities: CelestialEntity[] = [];
    initialCelestials.forEach(celestial => {
      physicsService3D.initializeCelestialBody(celestial);
      const body = physicsService3D.getNpcBody(celestial.id);
      if (body) {
        celestialEntities.push({ data: celestial, body: body });
      }
    });
    setCelestials(celestialEntities);

    aiService.spawnEntities(currentSystem);
    salvageService.clearSalvage();

    return () => {
      unsubPhysics3D();
      unsubEffects();
      unsubCollision();
      unsubDestruction();
      unsubAi();
      unsubSalvage();

      if (physicsService3D.getShipBody()) {
        physicsService3D.removeBody(physicsService3D.getShipBody());
      }
      physicsService3D.shipBody = null;
      setShipBody(null);

      npcsRef.current.forEach(entity => {
        physicsService3D.removeNpcBody(entity.data.id);
      });
      celestialsRef.current.forEach(entity => {
        physicsService3D.removeNpcBody(entity.data.id);
      });

      physicsService3D.clearAllProjectiles();
      aiService.clearNpcs();
      effectsService.clearEffects();

      setNpcs([]);
      setCelestials([]);
      setSalvage([]);
      setTarget(null);
      setVisualEffects([]);
      setProjectiles([]);
    };
  }, [view, currentSystem, systemEntryMode]);

  const handleSelectSystem = useCallback((system: StarSystem) => {
    setSelectedSystem(system);
  }, []);

  const handleJump = useCallback(
    (targetSys: StarSystem) => {
      const currentShip = playerShipService.getShip();
      const dist = getDistanceLY(currentSystem, targetSys);
      if (!targetSys || targetSys.id === currentSystem.id || currentShip.fuel < dist) return;

      setSelectedSystem(targetSys);
      setPendingGalaxyJump(null);
      audioService.playJumpSound();
      playerShipService.setShip({
        ...currentShip,
        fuel: Math.max(0, Number((currentShip.fuel - dist).toFixed(2))),
      });
      setView('HYPERSPACE');
      persistenceService.save(playerShipService.getShip(), targetSys);
    },
    [currentSystem]
  );

  const handleGalacticJump = useCallback((targetGalaxyIdx: number) => {
    const destGalaxy = getGalaxy(targetGalaxyIdx);
    const arrivalSystem = destGalaxy[7] || destGalaxy[0];
    setPendingGalaxyJump({ galaxyIndex: targetGalaxyIdx, system: arrivalSystem });
    setView('HYPERSPACE');
  }, []);

  const handleHyperspaceComplete = useCallback(() => {
    if (pendingGalaxyJump) {
      // Per canonical Alite lore, Galactic Hyperdrive is single-use and consumed on jump
      shipyardService.consumeEquipment(item => Boolean(item.stats.galacticJump));

      setGalaxyIndex(pendingGalaxyJump.galaxyIndex);
      commanderService.setGalaxyIndex(pendingGalaxyJump.galaxyIndex);
      setCurrentSystem(pendingGalaxyJump.system);
      setSelectedSystem(pendingGalaxyJump.system);
      setPendingGalaxyJump(null);
      setSystemEntryMode('JUMP');
      setView('SYSTEM');
      setLatestNotice({
        id: `galjump_${Date.now()}`,
        kind: 'achievement',
        title: `Entered ${GALAXY_NAMES[pendingGalaxyJump.galaxyIndex] || `Galaxy ${pendingGalaxyJump.galaxyIndex + 1}`}`,
        detail: 'Single-use Galactic Hyperdrive expended during intergalactic transit.',
        timestamp: Date.now(),
      });
      persistenceService.save(playerShipService.getShip(), pendingGalaxyJump.system, true);
      return;
    }

    setCurrentSystem(selectedSystem);
    setSystemEntryMode('JUMP');
    setView('SYSTEM');
  }, [pendingGalaxyJump, selectedSystem]);

  useEffect(() => {
    if (missileStatus === 'armed' && target) {
      setMissileStatus('locked');
      audioService.playMissileLockSound();
    } else if (missileStatus === 'locked' && !target) {
      setMissileStatus('armed');
    }
  }, [target, missileStatus]);

  const handleArmMissile = useCallback(() => {
    if (ship.missiles > 0) {
      setMissileStatus(currentStatus => {
        const next = currentStatus === 'unarmed' ? 'armed' : 'unarmed';
        if (next === 'armed') {
          audioService.playMissileArmSound();
        } else {
          audioService.playUIClick();
        }
        return next;
      });
    } else {
      audioService.playWeaponEmptySound();
    }
  }, [ship.missiles]);

  const handleFireLaser = useCallback(() => {
    weaponService.firePlayerWeapons();
  }, []);

  const launchLockedMissile = useCallback(() => {
    if (!target) return;
    const launch = playerShipService.fireMissile();
    if (launch.fired) {
      physicsService3D.fireProjectile(
        ship.id,
        launch.damage,
        480,
        'missile',
        target.entity.data.id,
        undefined,
        { ecmResistant: equipmentCapsRef.current.ecmJammer }
      );
      audioService.playMissileLaunchSound();
      setMissileStatus('unarmed');
    }
  }, [ship.id, target]);

  const handleFire = useCallback(() => {
    if (missileStatus === 'locked') {
      launchLockedMissile();
    } else if (missileStatus === 'armed') {
      setMissileStatus('unarmed');
    } else {
      weaponService.firePlayerWeapons();
    }
  }, [missileStatus, launchLockedMissile]);

  const handleRightClickMissile = useCallback(() => {
    if (missileStatus === 'locked') {
      launchLockedMissile();
      return;
    }

    if (ship.missiles <= 0) {
      audioService.playWeaponEmptySound();
      return;
    }

    if (!target && targetables.length > 0 && shipBodyRef.current) {
      let best = targetables[0];
      let bestDist = Infinity;
      for (const cand of targetables) {
        const d = shipBodyRef.current.position.distanceTo(cand.entity.body.position);
        const weight = cand.entity.data.isHostile ? d * 0.5 : d;
        if (weight < bestDist) {
          bestDist = weight;
          best = cand;
        }
      }
      setTarget(best);
      setMissileStatus('locked');
      audioService.playMissileLockSound();
      return;
    }

    if (target) {
      setMissileStatus('locked');
      audioService.playMissileLockSound();
    } else {
      setMissileStatus('armed');
      audioService.playMissileArmSound();
    }
  }, [missileStatus, launchLockedMissile, ship.missiles, target, targetables]);

  // --- Canonical Alite Tactical Equipment Handlers ---

  const handleActivateEcm = useCallback(() => {
    const liveShip = playerShipService.getShip();
    const caps = getShipEquipmentCapabilities(liveShip);
    if (!caps.ecmCapable) {
      audioService.playWeaponEmptySound();
      setLatestNotice({
        id: `no_ecm_${Date.now()}`,
        kind: 'legal',
        title: 'No E.C.M. Fitted',
        detail: 'Install a 1A E.C.M. System in Outfitting (TL 2+).',
        timestamp: Date.now(),
      });
      return;
    }
    if (liveShip.energy < 2.0) {
      audioService.playWeaponEmptySound();
      setLatestNotice({
        id: `ecm_energy_${Date.now()}`,
        kind: 'legal',
        title: 'Insufficient Energy',
        detail: 'E.C.M. pulse requires 2.0 capacitor energy.',
        timestamp: Date.now(),
      });
      return;
    }

    playerShipService.useEnergy(2.0);
    audioService.playEcmPulseSound();

    const origin = shipBodyRef.current ? shipBodyRef.current.position : liveShip.position;
    effectsService.createEcmPulseWave(origin);
    const { destroyedPositions } = physicsService3D.destroyMissilesInRadius(origin, 2600, true);
    destroyedPositions.forEach(pos => effectsService.createExplosion(pos, 'small'));
    if (destroyedPositions.length > 0) {
      audioService.playExplosionSound('small');
    }

    setIsEcmActive(true);
    if (ecmTimerRef.current) clearTimeout(ecmTimerRef.current);
    ecmTimerRef.current = setTimeout(() => setIsEcmActive(false), 2400);

    setLatestNotice({
      id: `ecm_${Date.now()}`,
      kind: 'bounty',
      title: 'E.C.M. Pulse Broadcast',
      detail:
        destroyedPositions.length > 0
          ? `Neutralized ${destroyedPositions.length} active missile${destroyedPositions.length > 1 ? 's' : ''} in vicinity!`
          : 'Countermeasure wave emitted — airspace clear of missiles.',
      timestamp: Date.now(),
    });
  }, []);

  const handleActivateEnergyBomb = useCallback(() => {
    const liveShip = playerShipService.getShip();
    const caps = getShipEquipmentCapabilities(liveShip);
    if (!caps.energyBomb) {
      audioService.playWeaponEmptySound();
      return;
    }

    const { consumed } = shipyardService.consumeEquipment(item => Boolean(item.stats.energyBomb));
    if (!consumed) return;

    const origin = shipBodyRef.current ? shipBodyRef.current.position : liveShip.position;
    audioService.playEnergyBombSound();
    effectsService.createEnergyBombWave(origin);

    const { destroyedPositions } = physicsService3D.destroyMissilesInRadius(origin, 4500, false);
    destroyedPositions.forEach(pos => effectsService.createExplosion(pos, 'small'));
    const { shipsDestroyed, asteroidsDestroyed } = damageService.applyEnergyBombBlast(origin, 4500);

    setLatestNotice({
      id: `ebomb_${Date.now()}`,
      kind: 'bounty',
      title: 'Energy Bomb Detonated!',
      detail: `Obliterated ${shipsDestroyed} hostile${shipsDestroyed === 1 ? '' : 's'}, ${asteroidsDestroyed} asteroid${asteroidsDestroyed === 1 ? '' : 's'}, and ${destroyedPositions.length} missile${destroyedPositions.length === 1 ? '' : 's'}.`,
      timestamp: Date.now(),
    });
  }, []);

  const handleActivateRetroRockets = useCallback(() => {
    const caps = getShipEquipmentCapabilities(playerShipService.getShip());
    if (caps.retroRocketsCharges <= 0) {
      audioService.playWeaponEmptySound();
      return;
    }

    const { fired, remaining } = shipyardService.useRetroRocketCharge();
    if (!fired) return;

    physicsService3D.applyRetroRocketsBurst(420);
    playerController3D.setThrottle(-0.4);
    audioService.playRetroRocketsSound();

    setLatestNotice({
      id: `retro_${Date.now()}`,
      kind: 'reputation',
      title: 'Retro Rockets Fired!',
      detail:
        remaining > 0
          ? `Inertia reversed! ${remaining} burst${remaining === 1 ? '' : 's'} remaining in Xasar thruster pack.`
          : 'Final retro-rocket burst expended — pack jettisoned.',
      timestamp: Date.now(),
    });
  }, []);

  const handleToggleCloak = useCallback(() => {
    const liveShip = playerShipService.getShip();
    const caps = getShipEquipmentCapabilities(liveShip);
    if (!caps.cloakingDevice) {
      audioService.playWeaponEmptySound();
      return;
    }
    const wasCloaked = playerShipService.isCloaked();
    const nowCloaked = playerShipService.toggleCloak();
    if (!wasCloaked && !nowCloaked) {
      audioService.playWeaponEmptySound();
      setLatestNotice({
        id: `cloak_low_${Date.now()}`,
        kind: 'legal',
        title: 'Cloak Unavailable',
        detail: 'Insufficient capacitor energy to engage stealth field.',
        timestamp: Date.now(),
      });
      return;
    }
    audioService.playCloakToggleSound(nowCloaked);
    setLatestNotice({
      id: `cloak_${Date.now()}`,
      kind: 'reputation',
      title: nowCloaked ? 'Cloaking Device Engaged' : 'Cloaking Field Disengaged',
      detail: nowCloaked
        ? 'Ship masked from hostile radar & missiles. Draining capacitor energy.'
        : 'Hull signature restored to normal sensors.',
      timestamp: Date.now(),
    });
  }, []);

  const executeEscapeCapsuleRecovery = useCallback(
    (autoTriggered: boolean) => {
      if (escapeTriggeredRef.current) return;
      const liveShip = playerShipService.getShip();
      const caps = getShipEquipmentCapabilities(liveShip);
      if (!caps.escapeCapsule) return;

      escapeTriggeredRef.current = true;
      shipyardService.consumeEquipment(item => Boolean(item.stats.escapeCapsule));
      playerShipService.setCloaked(false);

      const postConsumeShip = playerShipService.getShip();
      const lostCargoTons = postConsumeShip.cargo.reduce((s, c) => s + c.quantity * c.weight, 0);

      // Canonical Alite Escape Capsule: preserves credits & insured ship/equipment, loses cargo, clears police record
      commanderService.clearRecordByEscapePod();
      playerShipService.setShip({
        ...postConsumeShip,
        hull: postConsumeShip.maxHull,
        shields: postConsumeShip.maxShields,
        energy: postConsumeShip.maxEnergy,
        cargo: [],
        legalStatus: 'Clean',
      });

      audioService.playEscapeCapsuleSound();
      persistenceService.save(playerShipService.getShip(), currentSystem, true);
      setView('DOCKED');

      setModalConfig({
        isOpen: true,
        title: autoTriggered ? 'Auto-Eject: Escape Capsule Recovered' : 'Escape Capsule Recovered',
        message: `Your Xeeslan Escape Capsule was tracked and recovered by ${
          currentSystem.stationName || `${currentSystem.name} Station`
        }. GalCop Insurance replaced your ${postConsumeShip.type} and all fitted modules. ${
          lostCargoTons > 0 ? `${lostCargoTons}t of uninsured cargo was lost. ` : ''
        }Your GalCop legal record has been cleared to Clean.`,
        onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false })),
      });
    },
    [currentSystem]
  );

  const handleJettisonCargo = useCallback((commodityName: string) => {
    const liveShip = playerShipService.getShip();
    const caps = getShipEquipmentCapabilities(liveShip);
    if (caps.fuelScoopRate <= 0) {
      setLatestNotice({
        id: `jettison_denied_${Date.now()}`,
        kind: 'bounty',
        title: 'Fuel Scoop Required',
        detail: 'Install a 1B Solar Fuel Scoop in Outfitting to jettison cargo canisters in flight.',
        timestamp: Date.now(),
      });
      return;
    }

    const itemIdx = liveShip.cargo.findIndex(c => c.name === commodityName && c.quantity > 0);
    if (itemIdx === -1) return;

    const targetItem = liveShip.cargo[itemIdx];
    const nextCargo = liveShip.cargo
      .map((c, idx) => (idx === itemIdx ? { ...c, quantity: c.quantity - 1 } : c))
      .filter(c => c.quantity > 0);

    playerShipService.setShip({ ...liveShip, cargo: nextCargo });

    if (shipBodyRef.current) {
      const aftDir = shipBodyRef.current.quaternion.vmult(new CANNON.Vec3(0, 0, 1));
      const dropPos = shipBodyRef.current.position.vadd(aftDir.scale(80));
      salvageService.spawnSalvage(
        { x: dropPos.x, y: dropPos.y, z: dropPos.z },
        { name: targetItem.name, quantity: 1, weight: targetItem.weight }
      );
    }

    audioService.playUIClick();
    setLatestNotice({
      id: `jettison_${Date.now()}`,
      kind: 'reputation',
      title: 'Cargo Jettisoned',
      detail: `Ejected 1t ${targetItem.name} canister via Fuel Scoop chute.`,
      timestamp: Date.now(),
    });
  }, []);

  const handleToggleFlightMode = useCallback(() => {
    const next = playerController3D.toggleMode();
    audioService.playPipChangeSound(next === 'LANDING' ? 'sys' : 'eng');
  }, []);

  const handleToggleCameraMode = useCallback(() => {
    setCameraMode(prev => (prev === 'COCKPIT' ? 'CHASE' : 'COCKPIT'));
    audioService.playUIClick();
  }, []);

  const handleScoop = useCallback(
    (salvageId: string) => {
      const item = salvageRef.current.find(s => s.id === salvageId);
      if (!item) return;

      const currentShip = playerShipService.getShip();
      const canonicalWeight = getCommodityByName(item.contents.name)?.weight ?? item.contents.weight;
      const totalWeight = currentShip.cargo.reduce((acc, c) => acc + c.quantity * c.weight, 0);

      if (totalWeight + item.contents.quantity * canonicalWeight > currentShip.cargoCapacity + 0.001) {
        setModalConfig({
          isOpen: true,
          title: 'Cargo Hold Full',
          message: 'Not enough cargo space to scoop this canister.',
          onConfirm: () => setModalConfig(prev => ({ ...prev, isOpen: false })),
        });
        return;
      }

      const newCargo = currentShip.cargo.map(c => ({ ...c }));
      const existing = newCargo.find(c => c.name === item.contents.name);
      if (existing) {
        const prevQty = existing.quantity;
        const prevAvg = existing.avgPurchasePrice ?? 0;
        const nextQty = prevQty + item.contents.quantity;
        existing.quantity = nextQty;
        existing.weight = canonicalWeight;
        existing.avgPurchasePrice = Math.round((prevAvg * prevQty) / Math.max(1, nextQty));
      } else {
        newCargo.push({
          ...item.contents,
          weight: canonicalWeight,
          avgPurchasePrice: 0,
        });
      }
      playerShipService.setShip({ ...currentShip, cargo: newCargo });

      salvageService.removeSalvage(salvageId);
      setScoopableSalvage(null);

      audioService.playCargoScoopSound();
      setLatestNotice({
        id: `scoop_${Date.now()}`,
        kind: 'bounty',
        title: 'Cargo Scooped',
        detail: `Recovered ${item.contents.quantity}t ${item.contents.name} from wreckage.`,
        timestamp: Date.now(),
      });
    },
    []
  );

  const handlePipChange = useCallback(
    (system: 'sys' | 'eng' | 'wep') => {
      const pips = { ...ship.energyPips };
      if (pips[system] >= 4) return;

      const takeFrom: ('sys' | 'eng' | 'wep')[] = [];
      if (system === 'sys') takeFrom.push('wep', 'eng');
      if (system === 'eng') takeFrom.push('wep', 'sys');
      if (system === 'wep') takeFrom.push('eng', 'sys');

      let taken = false;
      for (const source of takeFrom) {
        if (pips[source] > 0) {
          pips[source]--;
          pips[system]++;
          taken = true;
          break;
        }
      }

      if (taken) {
        playerShipService.setEnergyPips(pips);
        audioService.playPipChangeSound(system);
      }
    },
    [ship]
  );

  const resetPips = useCallback(() => {
    playerShipService.setEnergyPips({ sys: 2, eng: 2, wep: 2 });
    audioService.playPipChangeSound();
  }, []);

  const executeDockingTransition = useCallback(() => {
    audioService.stopThrusterSound();
    audioService.playDockingSound();
    setView('DOCKED');

    const missionMessage = missionService.checkDockingCompletion(currentSystem.id, currentSystem.name);
    persistenceService.save(playerShipService.getShip(), currentSystem);

    if (missionMessage) {
      audioService.playMissionCompleteSound();
      setModalConfig({
        isOpen: true,
        title: 'Contract Dispatch',
        message: missionMessage,
        onConfirm: () => {
          setModalConfig(prev => ({ ...prev, isOpen: false }));
        },
      });
    }
  }, [currentSystem]);

  const handleDock = useCallback(() => {
    if (!canDock) return;
    executeDockingTransition();
  }, [canDock, executeDockingTransition]);

  const handleManualDock = useCallback(() => {
    executeDockingTransition();
  }, [executeDockingTransition]);

  const handleNewGame = useCallback(() => {
    playerShipService.reset();
    missionService.reset();
    commanderService.reset();
    ledgerService.reset();
    weaponService.reset();
    salvageService.clearSalvage();
    effectsService.clearEffects();
    aiService.clearNpcs();
    physicsService3D.clearAllProjectiles();

    setGalaxyIndex(0);
    setShip(playerShipService.getShip());
    setCommander(commanderService.getCommander());
    setActiveMission(null);
    setCurrentSystem(initialSystem);
    setSelectedSystem(initialSystem);
    setTarget(null);
    setMissileStatus('unarmed');
    setIsCloaked(false);
    setIsEcmActive(false);

    setSystemEntryMode('UNDOCK');
    setView('SYSTEM');
    audioService.stopThrusterSound();
    persistenceService.save(playerShipService.getShip(), initialSystem, true);
  }, []);

  const handleContinueGame = useCallback(() => {
    const savedState = persistenceService.load();
    if (savedState) {
      const savedGalaxyIdx = savedState.galaxyIndex ?? 0;
      const loadedGalaxy = getGalaxy(savedGalaxyIdx);
      setGalaxyIndex(savedGalaxyIdx);
      if (savedState.commander) {
        commanderService.setCommander(savedState.commander);
      }
      if (savedState.activeMission !== undefined) {
        missionService.restoreActiveMission(savedState.activeMission);
        setActiveMission(savedState.activeMission);
      }
      ledgerService.restore(savedState.ledger);
      playerShipService.setShip(savedState.ship);
      const savedSystem = loadedGalaxy.find(s => s.id === savedState.systemId) || loadedGalaxy[7] || loadedGalaxy[0];
      setCurrentSystem(savedSystem);
      setSelectedSystem(savedSystem);
      setSystemEntryMode('UNDOCK');
      setView('DOCKED');
    } else {
      handleNewGame();
    }
  }, [handleNewGame]);

  // Keyboard flight & Alite tactical equipment controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showSettings || showHelp) return;
      const key = e.key.toLowerCase();

      if (view === 'SYSTEM') {
        if (key === 'tab') {
          e.preventDefault();
          if (!pressedKeys.current.has('tab')) {
            handleToggleFlightMode();
          }
        }
        if (key === 'v') {
          if (!pressedKeys.current.has('v')) {
            handleToggleCameraMode();
          }
        }
        if (key === 't') handleTargetNext();
        if (key === 'u' || key === '1') handlePipChange('sys');
        if (key === 'i' || key === '2') handlePipChange('eng');
        if (key === 'o' || key === '3') handlePipChange('wep');
        if (key === 'p') resetPips();
        if (key === 'n' || key === 'm') {
          if (!pressedKeys.current.has(key)) {
            handleArmMissile();
          }
        }
        if (key === 'g') {
          if (!pressedKeys.current.has('g')) {
            handleActivateEcm();
          }
        }
        if (key === 'b') {
          if (!pressedKeys.current.has('b')) {
            handleActivateEnergyBomb();
          }
        }
        if (key === 'h') {
          if (!pressedKeys.current.has('h')) {
            handleActivateRetroRockets();
          }
        }
        if (key === 'k') {
          if (!pressedKeys.current.has('k')) {
            handleToggleCloak();
          }
        }
        if (key === 'j') {
          if (!pressedKeys.current.has('j')) {
            executeEscapeCapsuleRecovery(false);
          }
        }
        if (key === ' ') {
          e.preventDefault();
          if (!pressedKeys.current.has(' ')) {
            handleFire();
          }
        }
        if (key === 'c' || key === 'l') {
          if (!pressedKeys.current.has(key)) {
            handleDock();
          }
        }
      }

      pressedKeys.current.add(key);
    };
    const handleKeyUp = (e: KeyboardEvent) => pressedKeys.current.delete(e.key.toLowerCase());

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [
    view,
    showSettings,
    showHelp,
    handleTargetNext,
    handlePipChange,
    resetPips,
    handleArmMissile,
    handleActivateEcm,
    handleActivateEnergyBomb,
    handleActivateRetroRockets,
    handleToggleCloak,
    executeEscapeCapsuleRecovery,
    handleFire,
    handleDock,
    handleToggleFlightMode,
    handleToggleCameraMode,
  ]);

  useEffect(() => {
    if (view === 'SYSTEM') {
      document.body.style.cursor = 'crosshair';
    } else {
      document.body.style.cursor = 'default';
    }
  }, [view]);

  useEffect(() => {
    if (view === 'SYSTEM') {
      playerController3D.init();
      return () => {
        playerController3D.destroy();
      };
    }
  }, [view]);

  // Main 3D Flight Simulation Loop
  useEffect(() => {
    if (view !== 'SYSTEM') {
      audioService.stopThrusterSound();
      return;
    }

    audioService.startThrusterSound();

    let animationFrameId: number;
    let lastTime = performance.now();
    let scoopAccumulator = 0;

    const gameLoop = (timestamp: number) => {
      const deltaTime = Math.min(0.1, (timestamp - lastTime) / 1000);
      lastTime = timestamp;

      playerController3D.handlePlayerInput(pressedKeys.current, deltaTime);
      weaponService.update(deltaTime);
      aiService.update(deltaTime);
      physicsService3D.update(deltaTime);
      effectsService.update(deltaTime);
      playerShipService.rechargeSystems(deltaTime);

      const liveShip = playerShipService.getShip();
      setHasIncomingMissile(physicsService3D.hasIncomingMissile(liveShip.id));

      if (shipBodyRef.current) {
        const caps = equipmentCapsRef.current;

        // Station docking clearance proximity (Docking Computer expands range & speed)
        const station = celestialsRef.current.find(c => c.data.type === 'Station')?.body;
        if (station) {
          const distance = shipBodyRef.current.position.distanceTo(station.position);
          const speed = shipBodyRef.current.velocity.length();
          const dockDist = caps.dockingAssist ? 900 : 420;
          const dockSpeed = caps.dockingAssist ? 160 : 95;
          setCanDock(distance < dockDist && speed < dockSpeed);
        }

        // Solar Fuel Scooping near Star (sun-1)
        const star = celestialsRef.current.find(c => c.data.type === 'Star')?.body;
        if (star && caps.fuelScoopRate > 0) {
          const distToStar = shipBodyRef.current.position.distanceTo(star.position);
          if (distToStar < 3600 && liveShip.fuel < liveShip.maxFuel) {
            setIsFuelScooping(true);
            audioService.playFuelScoopTick();
            scoopAccumulator += deltaTime * caps.fuelScoopRate * 0.45;
            if (scoopAccumulator >= 0.05) {
              const nextFuel = Math.min(liveShip.maxFuel, Number((liveShip.fuel + scoopAccumulator).toFixed(2)));
              playerShipService.setShip({ ...liveShip, fuel: nextFuel });
              scoopAccumulator = 0;
            }
          } else {
            setIsFuelScooping(false);
          }
        } else {
          setIsFuelScooping(false);
        }

        // Salvage proximity + Fuel Scoop EM auto-tractor (per Alite ip_n_fuelscoop.xml)
        let closestSalvage: Salvage | null = null;
        let minSalvageDist = caps.fuelScoopRate > 0 ? 170 : 135;
        salvageRef.current.forEach(s => {
          const salvagePos = new CANNON.Vec3(s.position.x, s.position.y, s.position.z);
          const dist = shipBodyRef.current!.position.distanceTo(salvagePos);
          if (dist < minSalvageDist) {
            minSalvageDist = dist;
            closestSalvage = s;
          }
        });
        setScoopableSalvage(closestSalvage);

        if (closestSalvage && caps.fuelScoopRate > 0 && minSalvageDist < 120) {
          const cand = closestSalvage as Salvage;
          const totalWeight = liveShip.cargo.reduce((acc, c) => acc + c.quantity * c.weight, 0);
          if (totalWeight + cand.contents.quantity * cand.contents.weight <= liveShip.cargoCapacity) {
            handleScoop(cand.id);
          }
        }
      }

      audioService.updateThrusterSound(playerController3D.getThrottle());

      animationFrameId = requestAnimationFrame(gameLoop);
    };

    animationFrameId = requestAnimationFrame(gameLoop);

    return () => {
      cancelAnimationFrame(animationFrameId);
      audioService.stopThrusterSound();
    };
  }, [view, handleScoop]);

  // Hull Destruction: auto-trigger Escape Capsule if fitted, otherwise GAME_OVER
  useEffect(() => {
    if (ship.hull <= 0 && view !== 'GAME_OVER' && view !== 'START') {
      if (equipmentCapsRef.current.escapeCapsule) {
        executeEscapeCapsuleRecovery(true);
      } else {
        audioService.playExplosionSound();
        audioService.playGameOverSound();
        setView('GAME_OVER');
      }
    }
  }, [ship.hull, view, executeEscapeCapsuleRecovery]);

  const handleUndock = () => {
    audioService.playUndockingSound();
    setSystemEntryMode('UNDOCK');
    setView('SYSTEM');
    persistenceService.save(playerShipService.getShip(), currentSystem);
  };

  const handleAcceptMission = (mission: Mission) => {
    const res = missionService.acceptMission(mission);
    if (res.success) {
      audioService.playAcceptMissionSound();
    }
  };

  const openCommanderView = () => {
    if (view !== 'COMMANDER') {
      setReturnView(view === 'START' ? 'DOCKED' : view);
    }
    setView('COMMANDER');
  };

  const renderView = () => {
    switch (view) {
      case 'START':
        return (
          <StartScreen
            onNewGame={handleNewGame}
            onContinue={handleContinueGame}
            hasSave={persistenceService.hasSave()}
          />
        );
      case 'HYPERSPACE': {
        const destName = pendingGalaxyJump
          ? `${pendingGalaxyJump.system.name} (Galaxy ${pendingGalaxyJump.galaxyIndex + 1})`
          : selectedSystem.name;
        const jumpDist = pendingGalaxyJump ? undefined : getDistanceLY(currentSystem, selectedSystem);
        return (
          <HyperspaceView
            onComplete={handleHyperspaceComplete}
            destinationName={destName}
            distanceLY={jumpDist}
            isGalacticJump={Boolean(pendingGalaxyJump)}
          />
        );
      }
      case 'SYSTEM':
        return (
          <div style={{ position: 'relative', width: '100%', height: '100%', flexGrow: 1 }}>
            <SystemView
              cameraDirectionRef={cameraDirectionRef}
              currentSystem={currentSystem}
              ship={ship}
              onReturnToGalaxy={() => setView('GALAXY')}
              onDock={handleDock}
              onManualDock={handleManualDock}
              canDock={canDock}
              npcs={npcs}
              celestials={celestials}
              salvage={salvage}
              target={target}
              onFire={handleFire}
              onFireLaser={handleFireLaser}
              onRightClickMissile={handleRightClickMissile}
              onTargetNext={handleTargetNext}
              onScoop={handleScoop}
              projectiles={projectiles}
              visualEffects={visualEffects}
              shipBody={shipBody}
              pressedKeys={pressedKeys.current}
              scoopableSalvage={scoopableSalvage}
              missileStatus={missileStatus}
              energyPips={ship.energyPips}
              activeMission={activeMission}
              isFuelScooping={isFuelScooping}
              hasDockingComputer={equipmentCaps.dockingAssist}
              equipmentCaps={equipmentCaps}
              isCloaked={isCloaked}
              isEcmActive={isEcmActive}
              hasIncomingMissile={hasIncomingMissile}
              onActivateEcm={handleActivateEcm}
              onActivateEnergyBomb={handleActivateEnergyBomb}
              onActivateRetroRockets={handleActivateRetroRockets}
              onToggleCloak={handleToggleCloak}
              onActivateEscapeCapsule={() => executeEscapeCapsuleRecovery(false)}
              onJettisonCargo={handleJettisonCargo}
              latestNotice={latestNotice}
              flightMode={flightMode}
              cameraMode={cameraMode}
              onToggleFlightMode={handleToggleFlightMode}
              onToggleCameraMode={handleToggleCameraMode}
            />
          </div>
        );
      case 'DOCKED':
        return (
          <DockedView
            currentSystem={currentSystem}
            ship={ship}
            onUndock={handleUndock}
            onViewMarketplace={() => setView('MARKETPLACE')}
            onViewShipyard={() => setView('SHIPYARD')}
            onViewOutfitting={() => setView('OUTFITTING')}
            onViewMissionBoard={() => setView('MISSION_BOARD')}
            onViewComms={() => setView('COMMS')}
            onViewCommander={openCommanderView}
          />
        );
      case 'MARKETPLACE':
        return (
          <MarketplaceView
            currentSystem={currentSystem}
            ship={ship}
            onReturnToStation={() => setView('DOCKED')}
          />
        );
      case 'SHIPYARD':
        return (
          <ShipyardView
            currentSystem={currentSystem}
            ship={ship}
            onReturnToStation={() => setView('DOCKED')}
          />
        );
      case 'OUTFITTING':
        return (
          <OutfittingView
            currentSystem={currentSystem}
            ship={ship}
            onReturnToStation={() => setView('DOCKED')}
          />
        );
      case 'MISSION_BOARD':
        return (
          <MissionBoardView
            currentSystem={currentSystem}
            ship={ship}
            activeMission={activeMission}
            onAcceptMission={handleAcceptMission}
            onReturnToStation={() => setView('DOCKED')}
          />
        );
      case 'COMMS':
        return (
          <CommsView
            currentSystem={currentSystem}
            ship={ship}
            onReturnToStation={() => setView('DOCKED')}
          />
        );
      case 'COMMANDER':
        return (
          <CommanderView
            ship={ship}
            currentSystem={currentSystem}
            onClose={() => setView(returnView)}
          />
        );
      case 'GAME_OVER':
        return (
          <div className="flex-grow flex items-center justify-center p-6">
            <div className="text-center bg-slate-950/80 border border-red-500/40 rounded-xl p-10 max-w-md space-y-4">
              <h2 className="font-orbitron text-4xl text-red-500">ESCAPE POD LOST</h2>
              <p className="text-slate-300 text-sm">
                Your vessel was destroyed in the {currentSystem.name} sector. Final Rating:{' '}
                <span className="text-cyan-300 font-bold">{commander.combatRating}</span>.
              </p>
              <div className="flex justify-center gap-3 pt-2">
                {persistenceService.hasSave() && (
                  <button
                    onClick={() => {
                      audioService.playUIClick();
                      handleContinueGame();
                    }}
                    className="bg-slate-700 hover:bg-slate-600 text-white font-bold py-2.5 px-5 rounded transition"
                  >
                    Load Last Dock
                  </button>
                )}
                <button
                  onClick={() => {
                    audioService.playUIClick();
                    handleNewGame();
                  }}
                  className="bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2.5 px-5 rounded transition"
                >
                  New Commander
                </button>
              </div>
            </div>
          </div>
        );
      case 'GALAXY':
      default:
        return (
          <GalaxyMapView
            galaxy={galaxy}
            galaxyIndex={galaxyIndex}
            currentSystem={currentSystem}
            selectedSystem={selectedSystem}
            ship={ship}
            activeMission={activeMission}
            onSelectSystem={handleSelectSystem}
            onJump={handleJump}
            onEnterSystem={() => setView('SYSTEM')}
            onGalacticJump={handleGalacticJump}
          />
        );
    }
  };

  return (
    <div
      className="text-white font-sans min-h-screen h-screen flex flex-col overflow-hidden"
      style={{
        background:
          'radial-gradient(ellipse at 15% 15%, rgba(14, 116, 144, 0.16), transparent 50%), radial-gradient(ellipse at 85% 85%, rgba(88, 28, 135, 0.14), transparent 50%), #020617',
      }}
    >
      <div className="flex flex-col flex-grow min-h-0">
        {view !== 'START' && (
          <Header
            view={view}
            currentSystem={currentSystem}
            galaxyIndex={galaxyIndex}
            commanderName={commander.name}
            combatRating={commander.combatRating}
            credits={ship.credits}
            onOpenGalaxy={() => setView('GALAXY')}
            onOpenCommander={openCommanderView}
            onOpenSettings={() => setShowSettings(true)}
            onOpenHelp={() => setShowHelp(true)}
          />
        )}
        {renderView()}
        <Modal
          isOpen={modalConfig.isOpen}
          title={modalConfig.title}
          message={modalConfig.message}
          onConfirm={modalConfig.onConfirm}
          onCancel={modalConfig.onCancel}
          isConfirm={modalConfig.isConfirm}
        />
        {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
        {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
      </div>
    </div>
  );
};

export default App;
