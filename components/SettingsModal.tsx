import React, { useState, useEffect } from 'react';
import { settingsService, GameSettings, DifficultySetting } from '../services/settingsService';
import { audioService } from '../services/audioService';

interface SettingsModalProps {
  onClose: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
  const [settings, setSettings] = useState<GameSettings>(settingsService.getSettings());

  useEffect(() => {
    return settingsService.subscribe(() => {
      setSettings(settingsService.getSettings());
    });
  }, []);

  const update = (patch: Partial<GameSettings>) => {
    settingsService.updateSettings(patch);
  };

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-cyan-400/50 rounded-lg p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl space-y-5"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-between items-center border-b border-slate-700 pb-3">
          <h3 className="font-orbitron text-xl text-cyan-300">System Settings</h3>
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

        {/* Audio Sliders */}
        <div className="space-y-4">
          <h4 className="font-orbitron text-xs uppercase tracking-wider text-orange-300">
            Audio Systems
          </h4>
          <div>
            <div className="flex justify-between text-xs font-mono text-slate-300 mb-1">
              <span>Master Volume</span>
              <span>{Math.round(settings.masterVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.masterVolume}
              onChange={e => update({ masterVolume: parseFloat(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs font-mono text-slate-300 mb-1">
              <span>Weapons, Engines & UI SFX</span>
              <span>{Math.round(settings.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={e => update({ sfxVolume: parseFloat(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs font-mono text-slate-300 mb-1">
              <span>Cockpit & Station Ambience</span>
              <span>{Math.round(settings.ambienceVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.ambienceVolume}
              onChange={e => update({ ambienceVolume: parseFloat(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              onClick={() => audioService.playLaserSound('pulse')}
              className="text-[11px] font-mono px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-200"
            >
              Pulse Laser
            </button>
            <button
              onClick={() => audioService.playLaserSound('military')}
              className="text-[11px] font-mono px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-200"
            >
              Military Laser
            </button>
            <button
              onClick={() => audioService.playMissileLaunchSound()}
              className="text-[11px] font-mono px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-orange-200"
            >
              Missile
            </button>
            <button
              onClick={() => audioService.playShieldImpactSound(true)}
              className="text-[11px] font-mono px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-blue-200"
            >
              Shield Hit
            </button>
            <button
              onClick={() => audioService.playExplosionSound('large')}
              className="text-[11px] font-mono px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-red-200"
            >
              Explosion
            </button>
            <button
              onClick={() => audioService.playDockingSound()}
              className="text-[11px] font-mono px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-emerald-200"
            >
              Docking
            </button>
          </div>
        </div>

        {/* 3D Flight Controls */}
        <div className="space-y-3 border-t border-slate-800 pt-4">
          <h4 className="font-orbitron text-xs uppercase tracking-wider text-orange-300">
            3D Flight Controls
          </h4>

          <div className="flex items-center justify-between text-sm text-slate-200 gap-3">
            <span>Mouse Horizontal (X) Axis</span>
            <select
              value={settings.mouseSteeringAxis}
              onChange={e => update({ mouseSteeringAxis: e.target.value as 'yaw' | 'roll' })}
              className="bg-slate-800 border border-slate-600 rounded px-2.5 py-1 text-xs font-mono text-cyan-200"
            >
              <option value="yaw">Yaw (Modern Dogfight • Roll on A/D or Q/E)</option>
              <option value="roll">Roll (Classic Elite • Yaw on A/D or Q/E)</option>
            </select>
          </div>

          <label className="flex items-center justify-between text-sm text-slate-200 cursor-pointer gap-3">
            <span>Swap A/D and Q/E in Landing Mode (Tab)</span>
            <input
              type="checkbox"
              checked={settings.swapRollStrafeInLanding}
              onChange={e => update({ swapRollStrafeInLanding: e.target.checked })}
              className="w-4 h-4 accent-cyan-400 shrink-0"
            />
          </label>

          <label className="flex items-center justify-between text-sm text-slate-200 cursor-pointer">
            <span>Invert Pitch Axis (Pull Down to Pitch Up)</span>
            <input
              type="checkbox"
              checked={settings.invertPitch}
              onChange={e => update({ invertPitch: e.target.checked })}
              className="w-4 h-4 accent-cyan-400"
            />
          </label>

          <div>
            <div className="flex justify-between text-xs font-mono text-slate-300 mb-1">
              <span>Virtual Joystick Sensitivity</span>
              <span>{Math.round(settings.mouseSensitivity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={1.8}
              step={0.1}
              value={settings.mouseSensitivity}
              onChange={e => update({ mouseSensitivity: parseFloat(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>
        </div>

        {/* Navigation & Gameplay */}
        <div className="space-y-3 border-t border-slate-800 pt-4">
          <h4 className="font-orbitron text-xs uppercase tracking-wider text-orange-300">
            Navigation &amp; Difficulty
          </h4>

          <label className="flex items-center justify-between text-sm text-slate-200 cursor-pointer">
            <span>Show Trade Routes on Galaxy Map by default</span>
            <input
              type="checkbox"
              checked={settings.showTradeRoutes}
              onChange={e => update({ showTradeRoutes: e.target.checked })}
              className="w-4 h-4 accent-cyan-400"
            />
          </label>

          <label className="flex items-center justify-between text-sm text-slate-200 cursor-pointer">
            <span>Auto-Save on Docking &amp; Hyperspace Jump</span>
            <input
              type="checkbox"
              checked={settings.autoSave}
              onChange={e => update({ autoSave: e.target.checked })}
              className="w-4 h-4 accent-cyan-400"
            />
          </label>

          <div className="flex items-center justify-between text-sm text-slate-200">
            <span>Encounter Intensity</span>
            <select
              value={settings.difficulty}
              onChange={e => update({ difficulty: e.target.value as DifficultySetting })}
              className="bg-slate-800 border border-slate-600 rounded px-2.5 py-1 text-xs font-mono text-cyan-200"
            >
              <option value="Standard">Standard</option>
              <option value="Veteran">Veteran</option>
              <option value="Ironman">Ironman</option>
            </select>
          </div>
        </div>

        <div className="flex justify-between items-center pt-3 border-t border-slate-800">
          <button
            onClick={() => {
              audioService.playUIClick();
              settingsService.resetDefaults();
            }}
            className="text-xs font-mono text-slate-400 hover:text-orange-300 underline"
          >
            Restore Defaults
          </button>
          <button
            onClick={() => {
              audioService.playUIClick();
              onClose();
            }}
            className="bg-cyan-600 hover:bg-cyan-500 text-white font-orbitron font-bold text-sm px-5 py-2 rounded"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;
