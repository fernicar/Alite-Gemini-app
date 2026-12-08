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
                Full 6-DOF 3D flight using a Virtual Joystick Mouse + Keyboard (no pointer lock or middle-mouse button required). Switch between agile <strong className="text-cyan-300">COMBAT</strong> and precision <strong className="text-emerald-300">LANDING</strong> mode with <span className="font-mono text-white">Tab</span> to match your roll with rotating station docking slots—or press <span className="font-mono text-white">C</span> near the station for quick docking.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-xs">
                {[
                  ['Mouse Position', 'Pitch & Yaw (or Classic Roll in Settings)'],
                  ['A / D or Q / E', 'Precision Roll (Match Station Slot)'],
                  ['W / S or Scroll', 'Adjust Cruise Throttle (-40% to 100%)'],
                  ['X', 'Full Stop (Zero Throttle)'],
                  ['R / F', 'Vertical Maneuvering Thrusters Up / Down'],
                  ['Shift + A / D', 'Lateral Strafe (in Landing Mode)'],
                  ['Left Click / Space', 'Fire Primary Lasers (Hold for Auto-Fire)'],
                  ['Right Click / M', 'Lock & Launch Homing Missile'],
                  ['Tab', 'Toggle COMBAT vs LANDING Precision Mode'],
                  ['V', 'Switch COCKPIT vs 3D CHASE Camera'],
                  ['C / L', 'Quick Dock in Range (or Fly Aligned into Slot)'],
                  ['T • 1 / 2 / 3', 'Cycle Target • SYS / ENG / WEP Pips'],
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
                <strong className="text-emerald-300">Salvage Scooping:</strong> Destroyed vessels may jettison cargo canisters. Fly gently over canisters to scoop free trade goods.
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
                ['2C Military Laser', 'High-output combat laser for shredding Viper and Python shields.'],
                ['3B Long-Range FSD', 'Expands maximum hyperspace jump capacity by +3.5 LY.'],
                ['1B Solar Fuel Scoop', 'Automatically harvests hydrogen fuel when flying close to a system star.'],
                ['1A Docking Computer', 'Triples safe docking engagement range and speed tolerance near stations.'],
                ['1A E.C.M. System', 'Electronic countermeasures that reduce incoming missile lock damage.'],
                ['2A Galactic Hyperdrive', 'Enables intergalactic jumps between Galaxies I through VIII.'],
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
