import React, { useState } from 'react';
import { audioService } from '../services/audioService';

interface HelpModalProps {
  onClose: () => void;
}

type HelpTab = 'CONTROLS' | 'COMBAT' | 'TRADING' | 'NAVIGATION' | 'EQUIPMENT';

const HelpModal: React.FC<HelpModalProps> = ({ onClose }) => {
  const [tab, setTab] = useState<HelpTab>('CONTROLS');

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-cyan-400/50 rounded-lg p-6 w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-center border-b border-slate-700 pb-3 mb-4">
          <div>
            <h3 className="font-orbitron text-xl text-cyan-300">Alite Pilot&apos;s Manual</h3>
            <p className="text-xs font-mono text-slate-400">
              GalCop Flight Operations & Deep-Space Trade Handbook
            </p>
          </div>
          <button
            onClick={() => {
              audioService.playUIClick();
              onClose();
            }}
            className="text-slate-400 hover:text-white font-mono text-sm"
          >
            ✕ Close
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-1.5 mb-4 border-b border-slate-800 pb-3">
          {(['CONTROLS', 'COMBAT', 'TRADING', 'NAVIGATION', 'EQUIPMENT'] as HelpTab[]).map(t => (
            <button
              key={t}
              onClick={() => {
                audioService.playUIClick();
                setTab(t);
              }}
              className={`px-3 py-1.5 rounded text-xs font-orbitron transition ${
                tab === t
                  ? 'bg-cyan-600 text-white'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div className="flex-grow overflow-y-auto space-y-3 text-sm text-slate-300 pr-1">
          {tab === 'CONTROLS' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                Full 6-DOF 3D flight using a Virtual Joystick Mouse + Keyboard (no pointer lock or middle-mouse button required). Lateral strafe (<span className="font-mono text-emerald-300">Q / E</span>) and vertical thrusters (<span className="font-mono text-cyan-300">R / F</span>) are always available without rolling. Press <span className="font-mono text-white">Tab</span> to switch between agile <strong className="text-cyan-300">COMBAT</strong> and precision <strong className="text-emerald-300">LANDING</strong> speed/sensitivity (by default this also swaps <span className="font-mono text-white">A / D</span> and <span className="font-mono text-white">Q / E</span>; toggleable in Settings).
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-xs">
                {[
                  ['Mouse Position', 'Pitch & Yaw (or Classic Roll in Settings)'],
                  ['A / D', 'Roll (Match Station Slot) — or Yaw in Classic'],
                  ['Q / E', 'Lateral Strafe Left / Right (Always On)'],
                  ['Tab', 'Toggle COMBAT / LANDING (Swaps A/D ↔ Q/E if ON)'],
                  ['W / S or Scroll', 'Adjust Cruise Throttle (-40% to 100%)'],
                  ['X', 'Full Stop (Zero Throttle)'],
                  ['R / F', 'Vertical Maneuvering Thrusters Up / Down'],
                  ['Left Click / Space', 'Fire Primary Lasers (Hold for Auto-Fire)'],
                  ['Right Click / M', 'Lock & Launch Homing Missile'],
                  ['V', 'Switch COCKPIT vs 3D CHASE Camera'],
                  ['C / L', 'Quick Dock in Range (or Fly Aligned into Slot)'],
                  ['T • 1 / 2 / 3', 'Cycle Target • SYS / ENG / WEP Pips'],
                  ['G • B', 'Fire E.C.M. Pulse • Detonate Energy Bomb'],
                  ['H • K • J', 'Retro Rockets • Toggle Cloak • Eject Escape Pod'],
                ].map(([key, desc]) => (
                  <div key={key} className="bg-black/40 border border-slate-800 rounded p-2.5 flex justify-between gap-2">
                    <span className="text-cyan-300 font-bold shrink-0">{key}</span>
                    <span className="text-slate-300 text-right">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'COMBAT' && (
            <div className="space-y-2.5">
              <p>
                <strong className="text-cyan-200">Bounties & Ratings:</strong> Destroying Pirates automatically awards GalCop bounties and advances your Combat Rating from <em>Harmless</em> through <em>Elite</em>.
              </p>
              <p>
                <strong className="text-amber-300">Legal Status:</strong> Firing on peaceful Traders or GalCop Vipers adds criminal fines and escalates your status (<em>Clean → Offender → Fugitive → Public Enemy</em>). Clear fines at any non-Anarchy Starport Concourse.
              </p>
              <p>
                <strong className="text-cyan-200">Power Distribution:</strong> Shift pips to <span className="font-mono text-cyan-300">SYS</span> for faster shield regeneration, <span className="font-mono text-orange-300">ENG</span> for top speed, or <span className="font-mono text-red-300">WEP</span> for sustained laser output.
              </p>
              <p>
                <strong className="text-emerald-300">Salvage &amp; Asteroid Mining:</strong> Destroyed vessels and fractured asteroids drop salvage canisters. Equip a <em>Mining Laser</em> to crack asteroids rapidly for Minerals, Alloys, Gold, and Platinum, and install a <em>Fuel Scoop</em> to auto-tractor canisters on approach.
              </p>
              <p>
                <strong className="text-orange-300">Missiles &amp; Countermeasures:</strong> Hostile ships may launch homing missiles. Trigger your <em>E.C.M. System</em> (<span className="font-mono text-white">G</span>) to detonate incoming missiles, or install an <em>Escape Capsule</em> (<span className="font-mono text-white">J</span> / auto-eject on hull loss) to recover your insured ship and clear your criminal record.
              </p>
            </div>
          )}

          {tab === 'TRADING' && (
            <div className="space-y-2.5">
              <p>
                <strong className="text-emerald-300">Buy Low, Sell High:</strong> Agricultural worlds export Food & Grain cheaply; Industrial & High-Tech systems pay premiums for food while exporting Computers, Machinery, and Robotics.
              </p>
              <p>
                <strong className="text-cyan-200">Arbitrage Scanner & Trade Routes:</strong> Open the <em>Routes & Arbitrage</em> tab in any Marketplace to inspect real-time profit-per-tonne opportunities within jump range.
              </p>
              <p>
                <strong className="text-amber-300">Market Shocks & Operations:</strong> Watch the Galactic News Network for Boom/Famine/Shortage events. Experienced traders can also execute Market Manipulation ops (Foment Demand, Stockpile, Dump, Boycott) from the <em>Ledger & Ops</em> tab.
              </p>
              <p>
                <strong className="text-red-300">Contraband:</strong> Narcotics and Hand Weapons carry huge profits in Anarchy systems but risk customs fines in Alliance and Democracy ports.
              </p>
            </div>
          )}

          {tab === 'NAVIGATION' && (
            <div className="space-y-2.5">
              <p>
                <strong className="text-cyan-200">Hyperspace Jumps:</strong> Open the Galaxy Map to inspect 256 systems per galaxy. The cyan ring shows your current fuel jump radius; the dashed ring shows your maximum tank capacity.
              </p>
              <p>
                <strong className="text-orange-300">Solar Fuel Scooping:</strong> If you run low on fuel between stations, install a <em>1B Solar Fuel Scoop</em> in Outfitting and skim carefully near a system&apos;s central Star to harvest hydrogen fuel.
              </p>
              <p>
                <strong className="text-purple-300">Eight Galaxies:</strong> Equip a <em>2A Galactic Hyperdrive</em> in Outfitting to unlock intergalactic jumps at the bottom of the Galaxy Map across all 8 seeded galaxies.
              </p>
            </div>
          )}

          {tab === 'EQUIPMENT' && (
            <div className="space-y-2">
              {[
                ['Homing Missiles (Pylons)', 'Fitted individually on Missile Pylons in Outfitting; buy, sell, or launch with Right-Click / M.'],
                ['Pulse / Beam / Mining / Military Lasers', 'Canonical Alite weapons (TL 1–10). Mining Lasers deal 3x damage to Asteroids for rich ore yields.'],
                ['2A Large Cargo Bay (TL 1)', 'Expands cargo hold by +15t for high-volume commodities trading.'],
                ['1A E.C.M. System (TL 2)', 'Active [G] pulse destroys incoming missiles in range and dampens blast damage.'],
                ['1B Solar Fuel Scoop (TL 5)', 'Harvests hydrogen fuel near stars and auto-tractors nearby salvage canisters.'],
                ['1A Escape Capsule (TL 6)', 'Manual [J] or automatic ejection on ship destruction; preserves insured ship & credits and resets GalCop record (cargo lost).'],
                ['1A Energy Bomb (TL 7)', 'Single-use [B] shockwave obliterating nearby hostiles, asteroids, and missiles.'],
                ['2A Extra / 4A Naval Energy Unit (TL 8 / 12)', 'Boosts energy & shield recharge rate to 1.8x (Extra) or 2.6x (Naval). Mutually exclusive.'],
                ['1A Docking Computer (TL 9)', 'Expands safe docking clearance range and approach speed tolerance near stations.'],
                ['2A Galactic Hyperdrive (TL 10)', 'Single-use intergalactic jump drive bridging Galaxies I through VIII.'],
                ['1A Retro Rockets (TL 10)', '3–5 one-shot reverse-impulse bursts [H] for instant combat braking and evasion.'],
                ['1A Cloaking Device (TL 14)', 'Toggleable [K] stealth field that drains energy while hiding you from hostile AI and missile locks.'],
                ['1A E.C.M. Jammer (TL 14)', 'High-tech counter-countermeasure that prevents enemy E.C.M. systems from destroying your missiles.'],
              ].map(([name, desc]) => (
                <div key={name} className="bg-black/40 border border-slate-800 rounded p-2.5">
                  <p className="font-orbitron text-xs text-cyan-200">{name}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{desc}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-800 flex justify-end">
          <button
            onClick={() => {
              audioService.playUIClick();
              onClose();
            }}
            className="bg-cyan-600 hover:bg-cyan-500 text-white font-orbitron font-bold text-sm px-5 py-2 rounded"
          >
            Acknowledge
          </button>
        </div>
      </div>
    </div>
  );
};

export default HelpModal;
