import { Ship, StarSystem, Mission } from '../types';
import { CommanderData } from '../src/game/models/Commander';
import { commanderService } from './commanderService';
import { missionService } from './missionService';
import { settingsService } from './settingsService';
import { normalizeShipEquipment } from './shipService';
import { ledgerService, TradeLogEntry } from './ledgerService';

const SAVE_KEY = 'alite_save_v1';

export interface SaveState {
  ship: Ship;
  systemId: number;
  galaxyIndex?: number;
  commander?: CommanderData;
  activeMission?: Mission | null;
  ledger?: TradeLogEntry[];
}

export const persistenceService = {
  save: (ship: Ship, system: StarSystem, force: boolean = false) => {
    if (!force && !settingsService.getSettings().autoSave) return;
    const commander = commanderService.getCommander();
    const state: SaveState = {
      ship,
      systemId: system.id,
      galaxyIndex: system.galaxyIndex ?? commander.galaxyIndex ?? 0,
      commander,
      activeMission: missionService.getActiveMission(),
      ledger: ledgerService.getEntries(),
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error('Failed to save game', e);
    }
  },
  load: (): SaveState | null => {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as SaveState;
      if (parsed?.ship) {
        parsed.ship = normalizeShipEquipment(parsed.ship);
      }
      return parsed;
    } catch (e) {
      console.error('Failed to parse save', e);
      return null;
    }
  },
  hasSave: () => !!localStorage.getItem(SAVE_KEY),
  clear: () => localStorage.removeItem(SAVE_KEY),
};
