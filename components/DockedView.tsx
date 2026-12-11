import React, { useState, useMemo } from 'react';
import { Ship, StarSystem } from '../types';
import { ShipStatusPanel } from './ShipStatusPanel';
import { MarketIcon, ShipyardIcon, OutfittingIcon, MissionIcon } from './icons';
import { audioService } from '../services/audioService';
import { planetStationGenerator } from '../src/game/procedural/PlanetStationGenerator';
import { stationService } from '../services/stationService';
import { marketService } from '../services/marketService';
import { getGalaxy } from '../services/galaxyService';
import { commanderService } from '../services/commanderService';
import { COMMODITIES } from '../data/commodities';

interface DockedViewProps {
  currentSystem: StarSystem;
  ship: Ship;
  onUndock: () => void;
  onViewMarketplace: () => void;
  onViewShipyard: () => void;
  onViewOutfitting: () => void;
  onViewMissionBoard: () => void;
  onViewComms?: () => void;
  onViewCommander?: () => void;
}

const DockedView: React.FC<DockedViewProps> = ({
  currentSystem,
  ship,
  onUndock,
  onViewMarketplace,
  onViewShipyard,
  onViewOutfitting,
  onViewMissionBoard,
  onViewComms,
  onViewCommander,
}) => {
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const profile = useMemo(() => planetStationGenerator.getSystemProfile(currentSystem), [currentSystem]);
  const station = profile.primaryStation;
  const quotes = stationService.getQuotes(ship, currentSystem);
  const commander = commanderService.getCommander();

  const galacticNews = useMemo(() => {
    const galaxy = getGalaxy(currentSystem.galaxyIndex ?? 0);
    return marketService.getGalacticNews(galaxy);
  }, [currentSystem]);

  const handleServiceAction = (result: { success: boolean; message: string }) => {
    if (result.success) {
      audioService.playBuySound();
    } else {
      audioService.playUIClick();
    }
    setFeedback({ ok: result.success, text: result.message });
  };

  return (
    <main className="grid flex-grow grid-cols-1 gap-4 p-4 min-h-0 lg:grid-cols-[350px_1fr]">
      <aside className="space-y-4 overflow-y-auto">
        <ShipStatusPanel ship={ship} />
      </aside>

      <section
        className="rounded-lg border border-cyan-400/25 relative overflow-y-auto p-5 flex flex-col gap-5"
        style={{
          background:
            'radial-gradient(circle at 20% 15%, rgba(14, 116, 144, 0.22), transparent 55%), radial-gradient(circle at 85% 80%, rgba(234, 88, 12, 0.14), transparent 50%), rgba(4, 10, 22, 0.88)',
        }}
      >
        {/* Starport Header */}
        <div className="flex flex-wrap justify-between items-start gap-4 border-b border-cyan-400/20 pb-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-orange-300">
              Docked • {station.type}
            </p>
            <h2 className="font-orbitron text-2xl sm:text-3xl text-cyan-200 mt-0.5">
              {station.name}
            </h2>
            <p className="text-xs font-mono text-slate-400 mt-1">
              {currentSystem.name} System • {currentSystem.economy} / {currentSystem.government} • Tech Level {currentSystem.techLevel} • {station.faction}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <span className="px-2.5 py-1 rounded bg-slate-900/80 border border-cyan-500/30 text-cyan-300">
              Security: {station.securityLevel}%
            </span>
            <span className="px-2.5 py-1 rounded bg-slate-900/80 border border-slate-700 text-slate-300">
              {profile.starType}
            </span>
            <button
              onClick={() => {
                audioService.playUIClick();
                onUndock();
              }}
              className="bg-orange-600 hover:bg-orange-500 text-white font-orbitron font-bold py-2 px-6 rounded transition duration-200 shadow-lg shadow-orange-950/50"
            >
              Launch / Undock
            </button>
          </div>
        </div>

        {/* Service Feedback Banner */}
        {feedback && (
          <div
            className={`px-4 py-2.5 rounded border text-sm font-mono flex justify-between items-center ${
              feedback.ok
                ? 'bg-emerald-950/60 border-emerald-400/50 text-emerald-200'
                : 'bg-amber-950/60 border-amber-400/50 text-amber-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button onClick={() => setFeedback(null)} className="text-xs opacity-75 hover:opacity-100 ml-4">
              ✕
            </button>
          </div>
        )}

        {/* Quick Maintenance & Legal Services Bar */}
        <div className="bg-slate-900/70 border border-slate-700/80 rounded-lg p-4">
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-orbitron text-xs uppercase tracking-wider text-orange-300">
              Dockside Engineering & Legal Services
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              Fuel {quotes.fuelUnitPrice} ©/LY • Repair {quotes.repairUnitPrice} ©/hull • Missiles {quotes.missileUnitPrice} ©
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <button
              disabled={quotes.fuelNeeded <= 0.01}
              onClick={() => handleServiceAction(stationService.refuelFull(currentSystem))}
              className="text-left p-3 rounded-md border border-cyan-500/30 bg-slate-800/70 hover:bg-cyan-950/60 disabled:opacity-45 disabled:cursor-not-allowed transition"
            >
              <div className="flex justify-between items-center">
                <span className="font-orbitron text-xs text-cyan-200">Refuel Tank</span>
                <span className="font-mono text-xs text-yellow-300">
                  {quotes.fuelNeeded > 0.01 ? `${quotes.fuelCost.toLocaleString()} ©` : 'FULL'}
                </span>
              </div>
              <p className="text-[11px] font-mono text-slate-400 mt-1">
                {ship.fuel.toFixed(1)} / {ship.maxFuel.toFixed(1)} LY
              </p>
            </button>

            <button
              disabled={quotes.hullNeeded <= 0}
              onClick={() => handleServiceAction(stationService.repairHullFull(currentSystem))}
              className="text-left p-3 rounded-md border border-emerald-500/30 bg-slate-800/70 hover:bg-emerald-950/60 disabled:opacity-45 disabled:cursor-not-allowed transition"
            >
              <div className="flex justify-between items-center">
                <span className="font-orbitron text-xs text-emerald-200">Repair Hull</span>
                <span className="font-mono text-xs text-yellow-300">
                  {quotes.hullNeeded > 0 ? `${quotes.repairCost.toLocaleString()} ©` : '100%'}
                </span>
              </div>
              <p className="text-[11px] font-mono text-slate-400 mt-1">
                {Math.round(ship.hull)} / {ship.maxHull} Integrity
              </p>
            </button>

            <div className="text-left p-3 rounded-md border border-orange-500/30 bg-slate-800/70 flex flex-col justify-between gap-1.5">
              <div className="flex justify-between items-center">
                <span className="font-orbitron text-xs text-orange-200">Missile Rack</span>
                <span className="font-mono text-xs text-yellow-300">
                  {ship.missiles || 0} / {ship.maxMissiles || 0}
                </span>
              </div>
              <div className="flex gap-1.5">
                <button
                  disabled={quotes.missilesNeeded <= 0}
                  onClick={() => handleServiceAction(stationService.rearmMissiles(currentSystem))}
                  className="flex-1 text-[11px] font-mono font-bold py-1 px-2 rounded bg-orange-600/80 hover:bg-orange-500 disabled:bg-slate-700 disabled:opacity-50 text-white transition"
                >
                  {quotes.missilesNeeded > 0 ? `Rearm (${quotes.rearmCost.toLocaleString()} ©)` : 'ARMED'}
                </button>
                <button
                  disabled={(ship.missiles || 0) <= 0}
                  onClick={() => handleServiceAction(stationService.sellMissiles(currentSystem, 1))}
                  className="text-[11px] font-mono font-bold py-1 px-2 rounded bg-amber-700/80 hover:bg-amber-600 disabled:bg-slate-700 disabled:opacity-45 text-white transition"
                  title={`Sell 1 Homing Missile (+${quotes.missileSellPrice.toLocaleString()} ©)`}
                >
                  Sell 1
                </button>
              </div>
            </div>

            <button
              disabled={quotes.bountyOwed <= 0 || !quotes.canPayFinesHere}
              onClick={() => handleServiceAction(stationService.payLegalFines(currentSystem))}
              className={`text-left p-3 rounded-md border transition disabled:opacity-45 disabled:cursor-not-allowed ${
                quotes.bountyOwed > 0
                  ? 'border-red-500/50 bg-red-950/40 hover:bg-red-900/50'
                  : 'border-slate-600/50 bg-slate-800/70'
              }`}
            >
              <div className="flex justify-between items-center">
                <span className="font-orbitron text-xs text-red-200">GalCop Legal</span>
                <span className="font-mono text-xs text-yellow-300">
                  {quotes.bountyOwed > 0 ? `${quotes.bountyOwed.toLocaleString()} ©` : 'CLEAN'}
                </span>
              </div>
              <p className="text-[11px] font-mono text-slate-400 mt-1">
                {!quotes.canPayFinesHere
                  ? 'Unavailable in Anarchy'
                  : quotes.bountyOwed > 0
                  ? `Clear ${commander.legalStatus} status`
                  : 'No active warrants'}
              </p>
            </button>
          </div>
        </div>

        {/* Concourse Terminals Grid */}
        <div>
          <h3 className="font-orbitron text-xs uppercase tracking-wider text-orange-300 mb-3">
            Starport Concourse Terminals
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            <button
              onClick={() => {
                audioService.playUIClick();
                onViewMarketplace();
              }}
              className="group bg-slate-900/80 hover:bg-emerald-950/60 border border-emerald-500/35 hover:border-emerald-400 rounded-lg p-4 text-left transition duration-200"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded bg-emerald-600/20 text-emerald-300 border border-emerald-500/30">
                  <MarketIcon className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-orbitron text-base text-emerald-200 group-hover:text-white">
                    Commodities Market
                  </p>
                  <p className="text-xs text-slate-400">
                    Trade {COMMODITIES.length} goods, scan arbitrage &amp; run market ops
                  </p>
                </div>
              </div>
            </button>

            <button
              onClick={() => {
                audioService.playUIClick();
                onViewShipyard();
              }}
              className="group bg-slate-900/80 hover:bg-blue-950/60 border border-blue-500/35 hover:border-blue-400 rounded-lg p-4 text-left transition duration-200"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded bg-blue-600/20 text-blue-300 border border-blue-500/30">
                  <ShipyardIcon className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-orbitron text-base text-blue-200 group-hover:text-white">
                    Orbital Shipyard
                  </p>
                  <p className="text-xs text-slate-400">
                    Inspect hull specs, trade-ins & new vessels
                  </p>
                </div>
              </div>
            </button>

            <button
              onClick={() => {
                audioService.playUIClick();
                onViewOutfitting();
              }}
              className="group bg-slate-900/80 hover:bg-purple-950/60 border border-purple-500/35 hover:border-purple-400 rounded-lg p-4 text-left transition duration-200"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded bg-purple-600/20 text-purple-300 border border-purple-500/30">
                  <OutfittingIcon className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-orbitron text-base text-purple-200 group-hover:text-white">
                    Ship Outfitting
                  </p>
                  <p className="text-xs text-slate-400">
                    Lasers, Missiles, E.C.M., Energy Bombs, Escape Pods &amp; More
                  </p>
                </div>
              </div>
            </button>

            <button
              onClick={() => {
                audioService.playUIClick();
                onViewMissionBoard();
              }}
              className="group bg-slate-900/80 hover:bg-amber-950/60 border border-amber-500/35 hover:border-amber-400 rounded-lg p-4 text-left transition duration-200"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded bg-amber-600/20 text-amber-300 border border-amber-500/30">
                  <MissionIcon className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-orbitron text-base text-amber-200 group-hover:text-white">
                    Mission Board
                  </p>
                  <p className="text-xs text-slate-400">
                    Storyline campaign, freight, bounties & smuggling
                  </p>
                </div>
              </div>
            </button>

            {onViewComms && (
              <button
                onClick={() => {
                  audioService.playUIClick();
                  onViewComms();
                }}
                className="group bg-slate-900/80 hover:bg-cyan-950/60 border border-cyan-500/35 hover:border-cyan-400 rounded-lg p-4 text-left transition duration-200"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded bg-cyan-600/20 text-cyan-300 border border-cyan-500/30 font-orbitron font-bold text-sm w-10 h-10 flex items-center justify-center">
                    TX
                  </div>
                  <div>
                    <p className="font-orbitron text-base text-cyan-200 group-hover:text-white">
                      Station Lounge
                    </p>
                    <p className="text-xs text-slate-400">
                      Meet traders, GalCop officers & syndicate brokers
                    </p>
                  </div>
                </div>
              </button>
            )}

            {onViewCommander && (
              <button
                onClick={() => {
                  audioService.playUIClick();
                  onViewCommander();
                }}
                className="group bg-slate-900/80 hover:bg-indigo-950/60 border border-indigo-500/35 hover:border-indigo-400 rounded-lg p-4 text-left transition duration-200"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 font-orbitron font-bold text-sm w-10 h-10 flex items-center justify-center">
                    ID
                  </div>
                  <div>
                    <p className="font-orbitron text-base text-indigo-200 group-hover:text-white">
                      Commander Dossier
                    </p>
                    <p className="text-xs text-slate-400">
                      Rank ({commander.combatRating}), factions, medals & library
                    </p>
                  </div>
                </div>
              </button>
            )}
          </div>
        </div>

        {/* Bottom Intelligence Row: Galactic News & Local Planetary Survey */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-auto">
          <div className="bg-slate-900/65 border border-slate-700/70 rounded-lg p-4">
            <h4 className="font-orbitron text-xs uppercase tracking-wider text-cyan-300 mb-2">
              Galactic News Network (GNN)
            </h4>
            <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
              {galacticNews.length > 0 ? (
                galacticNews.map((item, idx) => (
                  <div key={`${item.systemId}-${idx}`} className="text-xs border-l-2 border-orange-400/60 pl-2.5 py-0.5">
                    <p className="font-bold text-orange-200">{item.title}</p>
                    <p className="text-slate-400">{item.description}</p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500 font-mono">
                  Sector markets operating within standard tolerances.
                </p>
              )}
            </div>
          </div>

          <div className="bg-slate-900/65 border border-slate-700/70 rounded-lg p-4">
            <h4 className="font-orbitron text-xs uppercase tracking-wider text-cyan-300 mb-2">
              System Celestial Survey ({profile.planets.length} Bodies)
            </h4>
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 font-mono text-xs">
              {profile.planets.map(planet => (
                <div
                  key={planet.name}
                  className="flex justify-between items-center bg-black/30 px-2.5 py-1.5 rounded border border-slate-800"
                >
                  <div>
                    <span className="text-cyan-200 font-semibold">{planet.name}</span>
                    <span className="text-slate-400 ml-2">{planet.type}</span>
                  </div>
                  <div className="text-right text-[11px] text-slate-400">
                    {planet.orbitalDistanceAU} AU • {planet.temperatureC}°C • {planet.atmosphere}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
};

export default DockedView;