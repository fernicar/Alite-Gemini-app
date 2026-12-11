import React, { useEffect, useState } from 'react';
import { Ship, Mission } from '../types';
import {
  ShieldIcon,
  FuelIcon,
  CargoIcon,
  CreditsIcon,
  HullIcon,
  EnergyIcon,
  MissionIcon,
  MissileIcon,
} from './icons';
import { commanderService } from '../services/commanderService';
import { missionService } from '../services/missionService';

export const ShipStatusPanel: React.FC<{ ship: Ship; activeMission?: Mission | null }> = ({
  ship,
  activeMission,
}) => {
  const [commander, setCommander] = useState(() => commanderService.getCommander());
  const [liveMission, setLiveMission] = useState<Mission | null>(
    activeMission !== undefined ? activeMission : missionService.getActiveMission()
  );

  useEffect(() => {
    const unsubCmd = commanderService.subscribe(() => {
      setCommander({ ...commanderService.getCommander() });
    });
    const unsubMis = missionService.subscribe(() => {
      setLiveMission(missionService.getActiveMission());
    });
    return () => {
      unsubCmd();
      unsubMis();
    };
  }, []);

  const displayMission = activeMission !== undefined ? activeMission : liveMission;

  const legalBadge =
    commander.legalStatus === 'Clean'
      ? 'bg-emerald-950/70 text-emerald-300 border-emerald-500/40'
      : commander.legalStatus === 'Offender'
      ? 'bg-amber-950/70 text-amber-300 border-amber-500/40'
      : 'bg-red-950/70 text-red-300 border-red-500/40';

  const usedCargo = ship.cargo.reduce((acc, item) => acc + item.quantity * item.weight, 0);

  return (
    <div className="bg-slate-800/60 p-3 rounded-lg border border-slate-700 space-y-2.5">
      <div className="border-b border-orange-300/30 pb-1.5 flex items-center justify-between gap-2">
        <h2 className="font-orbitron text-sm text-orange-300 truncate">
          {ship.name} <span className="text-slate-400 font-mono text-[10px]">({ship.type})</span>
        </h2>
        <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${legalBadge}`}>
          {commander.legalStatus}
        </span>
      </div>

      <div className="flex items-center justify-between text-[11px] font-mono bg-black/30 px-2 py-1 rounded">
        <span className="text-slate-400 truncate">{commander.name}</span>
        <span className="text-cyan-300 font-bold shrink-0 ml-2">{commander.combatRating}</span>
      </div>

      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HullIcon className="w-3 h-3 text-gray-400" /> Hull
          </div>
          <div className="font-mono text-gray-300">
            {ship.hull.toFixed(0)} / {ship.maxHull}
          </div>
        </div>
        <div className="w-full bg-gray-900/60 rounded-full h-1.5 overflow-hidden">
          <div
            className="bg-gray-300 h-1.5 rounded-full"
            style={{ width: `${Math.max(0, Math.min(100, (ship.hull / Math.max(1, ship.maxHull)) * 100))}%` }}
          />
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldIcon className="w-3 h-3 text-blue-400" /> Shields
          </div>
          <div className="font-mono text-blue-300">
            {ship.shields.toFixed(0)} / {ship.maxShields}
          </div>
        </div>
        <div className="w-full bg-blue-900/50 rounded-full h-1.5 overflow-hidden">
          <div
            className="bg-blue-400 h-1.5 rounded-full"
            style={{ width: `${Math.max(0, Math.min(100, (ship.shields / Math.max(1, ship.maxShields)) * 100))}%` }}
          />
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FuelIcon className="w-3 h-3 text-green-400" /> Fuel
          </div>
          <div className="font-mono text-green-300">
            {ship.fuel.toFixed(1)} / {ship.maxFuel.toFixed(1)} LY
          </div>
        </div>
        <div className="w-full bg-green-900/50 rounded-full h-1.5 overflow-hidden">
          <div
            className="bg-green-400 h-1.5 rounded-full"
            style={{ width: `${Math.max(0, Math.min(100, (ship.fuel / Math.max(0.1, ship.maxFuel)) * 100))}%` }}
          />
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <EnergyIcon className="w-3 h-3 text-yellow-400" /> Energy
          </div>
          <div className="font-mono text-yellow-300">
            {ship.energy.toFixed(1)} / {ship.maxEnergy.toFixed(1)}
          </div>
        </div>
        <div className="w-full bg-yellow-900/50 rounded-full h-1.5 overflow-hidden">
          <div
            className="bg-yellow-400 h-1.5 rounded-full"
            style={{ width: `${Math.max(0, Math.min(100, (ship.energy / Math.max(0.1, ship.maxEnergy)) * 100))}%` }}
          />
        </div>

        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-2">
            <CargoIcon className="w-3 h-3 text-yellow-400" /> Cargo
          </div>
          <div className="font-mono text-yellow-300">
            {usedCargo.toFixed(0)} / {ship.cargoCapacity} T
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MissileIcon className="w-3 h-3 text-red-400" /> Missiles
          </div>
          <div className="font-mono text-red-300">
            {ship.missiles} / {ship.maxMissiles}
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditsIcon className="w-3 h-3 text-purple-400" /> Credits
          </div>
          <div className="font-mono text-purple-300 font-bold">
            {ship.credits.toLocaleString()} ©
          </div>
        </div>
      </div>

      {displayMission && (
        <div className="border-t border-slate-700 pt-2 mt-1">
          <h3 className="font-orbitron text-xs text-yellow-300 mb-1 flex items-center gap-1.5">
            <MissionIcon className="w-3 h-3" /> Active Contract
          </h3>
          <p className="text-xs text-gray-200 font-bold truncate">{displayMission.title}</p>
          <div className="flex justify-between items-center text-[10px] font-mono text-gray-400 mt-1">
            <span>
              <span className={displayMission.status === 'Completed' ? 'text-green-400' : 'text-blue-300'}>
                {displayMission.status === 'Completed' ? 'Ready to Claim' : 'In Progress'}
              </span>
            </span>
            {displayMission.requiredKills ? (
              <span>
                Kills: {displayMission.currentKills || 0}/{displayMission.requiredKills}
              </span>
            ) : displayMission.destinationSystemName ? (
              <span className="text-purple-300">→ {displayMission.destinationSystemName}</span>
            ) : null}
          </div>
          {displayMission.status === 'Completed' && (
            <p className="text-[10px] text-emerald-400 font-mono mt-0.5">
              Dock at station to claim {displayMission.reward.toLocaleString()} ©.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
