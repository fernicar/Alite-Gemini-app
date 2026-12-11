/**
 * Settings Service - Persistent player audio, flight control, HUD, and gameplay preferences
 */

import { audioService } from './audioService';

export type DifficultySetting = 'Standard' | 'Veteran' | 'Ironman';
export type MouseSteeringAxis = 'yaw' | 'roll';

export interface GameSettings {
  masterVolume: number; // 0 - 1
  sfxVolume: number; // 0 - 1
  ambienceVolume: number; // 0 - 1
  mouseSteeringAxis: MouseSteeringAxis; // 'yaw' (modern arcade) or 'roll' (classic Elite)
  invertPitch: boolean;
  mouseSensitivity: number; // 0.4 - 1.8
  swapRollStrafeInLanding: boolean; // Swap A/D and Q/E when toggling Landing Mode with Tab
  showTradeRoutes: boolean;
  autoSave: boolean;
  difficulty: DifficultySetting;
  showDamageNumbers: boolean;
}

const STORAGE_KEY = 'alite_game_settings_v1';

const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.8,
  sfxVolume: 0.85,
  ambienceVolume: 0.45,
  mouseSteeringAxis: 'yaw',
  invertPitch: false,
  mouseSensitivity: 1.0,
  swapRollStrafeInLanding: true,
  showTradeRoutes: true,
  autoSave: true,
  difficulty: 'Standard',
  showDamageNumbers: true,
};

class SettingsService {
  private settings: GameSettings;
  private subscribers: (() => void)[] = [];

  constructor() {
    this.settings = this.load();
    this.syncAudio();
  }

  private load(): GameSettings {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  private persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage quota errors
    }
  }

  private syncAudio() {
    audioService.setVolumes(
      this.settings.masterVolume,
      this.settings.sfxVolume,
      this.settings.ambienceVolume
    );
  }

  public subscribe(cb: () => void): () => void {
    this.subscribers.push(cb);
    return () => {
      this.subscribers = this.subscribers.filter(fn => fn !== cb);
    };
  }

  public getSettings(): GameSettings {
    return this.settings;
  }

  public updateSettings(patch: Partial<GameSettings>) {
    this.settings = { ...this.settings, ...patch };
    this.syncAudio();
    this.persist();
    this.subscribers.forEach(cb => cb());
  }

  public resetDefaults() {
    this.settings = { ...DEFAULT_SETTINGS };
    this.syncAudio();
    this.persist();
    this.subscribers.forEach(cb => cb());
  }
}

export const settingsService = new SettingsService();
