import React, { useState, useEffect, useMemo } from 'react';
import { Ship, StarSystem } from '../types';
import { commanderService } from '../services/commanderService';
import {
  CommanderData,
  ACHIEVEMENT_CATALOG,
  computeCombatRating,
} from '../src/game/models/Commander';
import { SHIPS_FOR_SALE } from '../data/ships';
import { MODEL_CATALOG, LIBRARY_RECOGNITION_KEYS } from '../data/shipMapping';
import { planetStationGenerator } from '../src/game/procedural/PlanetStationGenerator';
import { GALAXY_NAMES } from '../services/galaxyService';
import { ShipPreview } from './ShipPreview';
import { audioService } from '../services/audioService';

interface CommanderViewProps {
  ship: Ship;
  currentSystem: StarSystem;
  onClose: () => void;
}

const STORYLINE_CHAPTERS = [
  { id: 'intro_trade', title: 'Chapter I: Frontier Relief Courier', desc: 'Deliver medical relief supplies across star systems.' },
  { id: 'pirate_raiders', title: 'Chapter II: Break the Rimward Ambush', desc: 'Eliminate 3 hostile pirate raiders.' },
  { id: 'constrictor_hunt', title: 'Chapter III: Hunt the Constrictor', desc: 'Track and destroy the stolen experimental Constrictor prototype.' },
];

const CommanderView: React.FC<CommanderViewProps> = ({ ship, currentSystem, onClose }) => {
  const [commander, setCommander] = useState<CommanderData>(commanderService.getCommander());
  const [activeTab, setActiveTab] = useState<'DOSSIER' | 'LIBRARY'>('DOSSIER');
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(commander.name);
  const [selectedLibraryKey, setSelectedLibraryKey] = useState<string>('cobra_mk_iii');

  useEffect(() => {
    return commanderService.subscribe(() => {
      setCommander({ ...commanderService.getCommander() });
    });
  }, []);

  const ratingInfo = useMemo(() => computeCombatRating(commander.kills), [commander.kills]);
  const systemProfile = useMemo(
    () => planetStationGenerator.getSystemProfile(currentSystem),
    [currentSystem]
  );

  const libraryEntries = useMemo(() => {
    return LIBRARY_RECOGNITION_KEYS.map(key => {
      const cat = MODEL_CATALOG[key];
      const saleEntry = SHIPS_FOR_SALE.find(
        s => s.type.toLowerCase() === cat.displayName.toLowerCase()
      );
      return {
        key,
        name: cat.displayName,
        category: cat.category,
        manufacturer: saleEntry?.spec.manufacturer || cat.manufacturer || 'GalCop Archive',
        roleClass: saleEntry?.spec.class || cat.roleClass || 'Spacecraft',
        description: saleEntry?.spec.description || cat.description || '',
        accentColor: cat.accentColor,
        saleEntry,
      };
    });
  }, []);

  const selectedLibraryEntry = useMemo(
    () => libraryEntries.find(e => e.key === selectedLibraryKey) || libraryEntries[2] || libraryEntries[0],
    [libraryEntries, selectedLibraryKey]
  );

  const handleSaveName = () => {
    commanderService.setName(nameInput);
    setEditingName(false);
    audioService.playUIClick();
  };

  const legalColor =
    commander.legalStatus === 'Clean'
      ? 'text-emerald-300 border-emerald-500/40 bg-emerald-950/40'
      : commander.legalStatus === 'Offender'
      ? 'text-amber-300 border-amber-500/40 bg-amber-950/40'
      : 'text-red-300 border-red-500/40 bg-red-950/40';

  return (
    <main className="flex-grow p-4 min-h-0 flex flex-col">
      <section className="bg-black/65 rounded-lg border border-cyan-400/25 p-5 flex flex-col gap-4 flex-grow min-h-0 overflow-hidden">
        {/* Header + Tabs */}
        <div className="flex flex-wrap justify-between items-center gap-3 border-b border-cyan-400/20 pb-3">
          <div className="flex items-center gap-4">
            <h2 className="font-orbitron text-2xl text-cyan-300">Pilot Federation Registry</h2>
            <div className="flex bg-slate-900 rounded border border-slate-700 p-0.5 text-xs font-orbitron">
              <button
                onClick={() => {
                  audioService.playUIClick();
                  setActiveTab('DOSSIER');
                }}
                className={`px-3 py-1.5 rounded transition ${
                  activeTab === 'DOSSIER' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Commander Dossier
              </button>
              <button
                onClick={() => {
                  audioService.playUIClick();
                  setActiveTab('LIBRARY');
                }}
                className={`px-3 py-1.5 rounded transition ${
                  activeTab === 'LIBRARY' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Galactic Library
              </button>
            </div>
          </div>

          <button
            onClick={() => {
              audioService.playUIClick();
              onClose();
            }}
            className="bg-orange-600 hover:bg-orange-500 text-white font-bold py-2 px-4 rounded transition"
          >
            Back
          </button>
        </div>

        {activeTab === 'DOSSIER' ? (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 overflow-y-auto pr-1 flex-grow">
            {/* Column 1: Identity, Combat Rating & Legal */}
            <div className="space-y-4">
              <div className="bg-slate-900/75 border border-slate-700 rounded-lg p-4 space-y-3">
                <div className="flex justify-between items-start gap-2">
                  {editingName ? (
                    <div className="flex gap-2 w-full">
                      <input
                        type="text"
                        value={nameInput}
                        onChange={e => setNameInput(e.target.value)}
                        maxLength={28}
                        className="flex-1 bg-slate-950 border border-cyan-400 rounded px-2 py-1 text-sm text-white font-orbitron"
                      />
                      <button
                        onClick={handleSaveName}
                        className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <p className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                          Registered Pilot
                        </p>
                        <h3 className="font-orbitron text-xl text-white">{commander.name}</h3>
                      </div>
                      <button
                        onClick={() => {
                          setNameInput(commander.name);
                          setEditingName(true);
                        }}
                        className="text-xs font-mono text-cyan-400 hover:text-cyan-200 underline"
                      >
                        Rename
                      </button>
                    </>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 font-mono text-xs pt-1">
                  <div className="bg-black/40 p-2.5 rounded border border-slate-800">
                    <span className="text-slate-500 block">ACTIVE VESSEL</span>
                    <span className="text-cyan-200 font-bold">{ship.type}</span>
                  </div>
                  <div className="bg-black/40 p-2.5 rounded border border-slate-800">
                    <span className="text-slate-500 block">SECTOR</span>
                    <span className="text-slate-200 truncate block">
                      {GALAXY_NAMES[commander.galaxyIndex]?.split('—')[0] || `Galaxy ${commander.galaxyIndex + 1}`}
                    </span>
                  </div>
                </div>

                {/* Combat Rating Progress */}
                <div className="bg-black/40 p-3 rounded border border-slate-700/80 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-mono text-slate-400">COMBAT RATING</span>
                    <span className={`font-orbitron font-bold text-sm ${ratingInfo.current.color}`}>
                      {ratingInfo.current.rating}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-500 to-amber-400 transition-all duration-300"
                      style={{ width: `${ratingInfo.progressPercent}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-mono text-slate-400">
                    <span>Weighted Kills: {ratingInfo.totalKills}</span>
                    <span>
                      {ratingInfo.next
                        ? `Next: ${ratingInfo.next.rating} (${ratingInfo.next.killsRequired})`
                        : 'Maximum Rank Achieved'}
                    </span>
                  </div>
                </div>

                {/* Legal Status */}
                <div className={`p-3 rounded border font-mono text-xs flex justify-between items-center ${legalColor}`}>
                  <div>
                    <span className="block opacity-75">GALCOP LEGAL STATUS</span>
                    <span className="font-orbitron text-sm font-bold">{commander.legalStatus}</span>
                  </div>
                  <div className="text-right">
                    <span className="block opacity-75">OUTSTANDING FINES</span>
                    <span className="font-bold">{commander.bountyOwed.toLocaleString()} ©</span>
                  </div>
                </div>
              </div>

              {/* Career Statistics */}
              <div className="bg-slate-900/75 border border-slate-700 rounded-lg p-4">
                <h4 className="font-orbitron text-xs uppercase tracking-wider text-orange-300 mb-3">
                  Flight & Trade Telemetry
                </h4>
                <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                  <div className="bg-black/35 p-2 rounded">
                    <span className="text-slate-500 block">PIRATES DESTROYED</span>
                    <span className="text-emerald-300 font-bold text-sm">{commander.kills.pirates}</span>
                  </div>
                  <div className="bg-black/35 p-2 rounded">
                    <span className="text-slate-500 block">BOUNTIES EARNED</span>
                    <span className="text-yellow-300 font-bold text-sm">
                      {commander.bountiesEarned.toLocaleString()} ©
                    </span>
                  </div>
                  <div className="bg-black/35 p-2 rounded">
                    <span className="text-slate-500 block">TRADES / TONNES</span>
                    <span className="text-cyan-200 font-bold text-sm">
                      {commander.tradesCompleted} / {commander.totalCargoTraded}t
                    </span>
                  </div>
                  <div className="bg-black/35 p-2 rounded">
                    <span className="text-slate-500 block">NET TRADE PROFIT</span>
                    <span
                      className={`font-bold text-sm ${
                        commander.totalTradeProfit >= 0 ? 'text-emerald-300' : 'text-red-400'
                      }`}
                    >
                      {commander.totalTradeProfit >= 0 ? '+' : ''}
                      {commander.totalTradeProfit.toLocaleString()} ©
                    </span>
                  </div>
                  <div className="bg-black/35 p-2 rounded">
                    <span className="text-slate-500 block">SYSTEMS VISITED</span>
                    <span className="text-purple-300 font-bold text-sm">
                      {commander.visitedSystems.length}
                    </span>
                  </div>
                  <div className="bg-black/35 p-2 rounded">
                    <span className="text-slate-500 block">CONTRACTS DONE</span>
                    <span className="text-blue-300 font-bold text-sm">
                      {commander.missionsCompleted}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Column 2: Faction Reputation & Storyline Progress */}
            <div className="space-y-4">
              <div className="bg-slate-900/75 border border-slate-700 rounded-lg p-4">
                <h4 className="font-orbitron text-xs uppercase tracking-wider text-orange-300 mb-3">
                  Faction Standing
                </h4>
                <div className="space-y-3">
                  {(Object.entries(commander.factionReputation) as [string, number][]).map(([faction, rep]) => {
                    const pct = Math.round(((rep + 100) / 200) * 100);
                    const standing =
                      rep >= 50
                        ? 'Allied'
                        : rep >= 15
                        ? 'Friendly'
                        : rep <= -40
                        ? 'Hostile'
                        : rep <= -10
                        ? 'Unfriendly'
                        : 'Neutral';
                    const barColor =
                      rep >= 15 ? 'bg-emerald-400' : rep <= -10 ? 'bg-red-400' : 'bg-cyan-400';
                    return (
                      <div key={faction} className="space-y-1">
                        <div className="flex justify-between text-xs font-mono">
                          <span className="text-slate-200">{faction}</span>
                          <span className="text-slate-400">
                            {standing} ({rep > 0 ? `+${rep}` : rep})
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-800 rounded overflow-hidden">
                          <div className={`h-full ${barColor} transition-all`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-slate-900/75 border border-slate-700 rounded-lg p-4">
                <h4 className="font-orbitron text-xs uppercase tracking-wider text-purple-300 mb-3">
                  Campaign: The Frontier Chronicles
                </h4>
                <div className="space-y-2.5">
                  {STORYLINE_CHAPTERS.map(ch => {
                    const done = commander.completedStorylineSteps.includes(ch.id);
                    return (
                      <div
                        key={ch.id}
                        className={`p-3 rounded border text-xs ${
                          done
                            ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-100'
                            : 'bg-black/35 border-slate-700/80 text-slate-300'
                        }`}
                      >
                        <div className="flex justify-between items-center font-bold">
                          <span>{ch.title}</span>
                          <span className="font-mono text-[10px]">
                            {done ? 'COMPLETED' : 'PENDING'}
                          </span>
                        </div>
                        <p className="text-slate-400 mt-1">{ch.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Column 3: Achievements / Medals */}
            <div className="bg-slate-900/75 border border-slate-700 rounded-lg p-4 flex flex-col">
              <div className="flex justify-between items-center mb-3">
                <h4 className="font-orbitron text-xs uppercase tracking-wider text-yellow-300">
                  Commendations & Medals
                </h4>
                <span className="text-xs font-mono text-slate-400">
                  {Object.keys(commander.unlockedAchievements).length} / {ACHIEVEMENT_CATALOG.length}
                </span>
              </div>
              <div className="space-y-2 overflow-y-auto pr-1">
                {ACHIEVEMENT_CATALOG.map(ach => {
                  const unlocked = !!commander.unlockedAchievements[ach.id];
                  return (
                    <div
                      key={ach.id}
                      className={`p-2.5 rounded border transition ${
                        unlocked
                          ? 'bg-amber-950/35 border-amber-400/50'
                          : 'bg-black/30 border-slate-800 opacity-55'
                      }`}
                    >
                      <div className="flex justify-between items-center">
                        <span
                          className={`text-xs font-orbitron font-bold ${
                            unlocked ? 'text-yellow-300' : 'text-slate-400'
                          }`}
                        >
                          {ach.title}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">{ach.category}</span>
                      </div>
                      <p className="text-[11px] text-slate-300 mt-0.5">{ach.description}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* TAB 2: GALACTIC SHIP & SYSTEM LIBRARY */
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 overflow-y-auto pr-1 flex-grow">
            {/* Ship Encyclopedia */}
            <div className="bg-slate-900/75 border border-slate-700 rounded-lg p-4 flex flex-col gap-3">
              <h3 className="font-orbitron text-sm uppercase tracking-wider text-orange-300">
                Spacecraft Recognition Manual
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {libraryEntries.map(entry => (
                  <button
                    key={entry.key}
                    onClick={() => {
                      audioService.playUIClick();
                      setSelectedLibraryKey(entry.key);
                    }}
                    className={`px-2.5 py-1 rounded text-xs font-mono border transition ${
                      selectedLibraryEntry.key === entry.key
                        ? 'bg-cyan-600/30 border-cyan-400 text-cyan-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    {entry.name}
                  </button>
                ))}
              </div>

              <div className="h-56 bg-black/50 rounded border border-slate-700 overflow-hidden">
                <ShipPreview
                  shipType={selectedLibraryEntry.key}
                  accentColor={selectedLibraryEntry.accentColor}
                  className="w-full h-full"
                />
              </div>

              <div>
                <div className="flex justify-between items-baseline">
                  <h4 className="font-orbitron text-lg text-cyan-200">{selectedLibraryEntry.name}</h4>
                  <span className="font-mono text-xs text-yellow-300">
                    {selectedLibraryEntry.saleEntry
                      ? `${selectedLibraryEntry.saleEntry.price.toLocaleString()} ©`
                      : selectedLibraryEntry.category === 'station'
                      ? 'ORBITAL STRUCTURE'
                      : 'NPC / ARCHIVE HULL'}
                  </span>
                </div>
                <p className="text-xs font-mono text-slate-400 mb-2">
                  {selectedLibraryEntry.manufacturer} • {selectedLibraryEntry.roleClass}
                </p>
                {selectedLibraryEntry.description && (
                  <p className="text-xs text-slate-300 leading-relaxed mb-3">
                    {selectedLibraryEntry.description}
                  </p>
                )}
                {selectedLibraryEntry.saleEntry ? (
                  <div className="grid grid-cols-3 gap-2 font-mono text-xs bg-black/35 p-2.5 rounded">
                    <div>Hull: <span className="text-cyan-300">{selectedLibraryEntry.saleEntry.spec.hull}</span></div>
                    <div>Shields: <span className="text-cyan-300">{selectedLibraryEntry.saleEntry.spec.shields}</span></div>
                    <div>Speed: <span className="text-cyan-300">{selectedLibraryEntry.saleEntry.spec.speed}</span></div>
                    <div>Cargo: <span className="text-cyan-300">{selectedLibraryEntry.saleEntry.spec.cargoCapacity}t</span></div>
                    <div>Jump: <span className="text-cyan-300">{selectedLibraryEntry.saleEntry.spec.jumpRange} LY</span></div>
                    <div>Missiles: <span className="text-cyan-300">{selectedLibraryEntry.saleEntry.spec.maxMissiles || 0}</span></div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 font-mono text-xs bg-black/35 p-2.5 rounded">
                    <div>Classification: <span className="text-cyan-300">{selectedLibraryEntry.roleClass}</span></div>
                    <div>Model Source: <span className="text-emerald-300">{selectedLibraryEntry.key}.dat.txt</span></div>
                  </div>
                )}
              </div>
            </div>

            {/* Local System Celestial Catalog */}
            <div className="bg-slate-900/75 border border-slate-700 rounded-lg p-4 flex flex-col gap-3">
              <div className="flex justify-between items-baseline">
                <h3 className="font-orbitron text-sm uppercase tracking-wider text-orange-300">
                  Celestial Survey: {currentSystem.name}
                </h3>
                <span className="text-xs font-mono text-cyan-300">{systemProfile.starType}</span>
              </div>
              <p className="text-xs text-slate-300">{currentSystem.description}</p>
              <div className="space-y-2.5 overflow-y-auto pr-1">
                {systemProfile.planets.map(planet => (
                  <div
                    key={planet.name}
                    className="p-3 rounded bg-black/40 border border-slate-700/80 font-mono text-xs space-y-1"
                  >
                    <div className="flex justify-between items-center">
                      <span className="text-cyan-200 font-bold text-sm">{planet.name}</span>
                      <span className="text-orange-300">{planet.type}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-slate-400">
                      <span>Orbit: {planet.orbitalDistanceAU} AU</span>
                      <span>Radius: {planet.radiusKm.toLocaleString()} km</span>
                      <span>Gravity: {planet.gravityG} G</span>
                      <span>Temp: {planet.temperatureC}°C</span>
                      <span>Atmo: {planet.atmosphere}</span>
                      <span>Moons: {planet.moonCount}</span>
                    </div>
                    <p className="text-emerald-300/90 text-[11px]">
                      Resources: {planet.resources.join(', ')}
                    </p>
                    {planet.specialFeatures.length > 0 && (
                      <p className="text-purple-300 text-[11px]">
                        Notable: {planet.specialFeatures.join(', ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </main>
  );
};

export default CommanderView;
