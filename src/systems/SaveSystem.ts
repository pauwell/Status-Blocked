import type { GameplaySimulation } from './GameplaySimulation';

const SAVE_KEY = 'status-blocked-campaign-v1';
const TUTORIAL_KEY = 'status-blocked-tutorial-v1';

export class SaveSystem {
  static hasSave(storage: Storage = localStorage): boolean {
    try { return storage.getItem(SAVE_KEY) !== null; } catch { return false; }
  }

  static save(simulation: GameplaySimulation, storage: Storage = localStorage): void {
    try { storage.setItem(SAVE_KEY, simulation.serialize()); } catch { /* Storage may be unavailable or full. */ }
  }

  static load(simulation: GameplaySimulation, storage: Storage = localStorage): boolean {
    let saved: string | null;
    try { saved = storage.getItem(SAVE_KEY); } catch { return false; }
    if (!saved) return false;
    try {
      simulation.restore(saved);
      return true;
    } catch {
      storage.removeItem(SAVE_KEY);
      return false;
    }
  }

  static saveTutorial(step: number, lastShown: number, storage: Storage = localStorage): void {
    try { storage.setItem(TUTORIAL_KEY, JSON.stringify({ step, lastShown })); } catch { /* Storage may be unavailable or full. */ }
  }

  static loadTutorial(storage: Storage = localStorage): { step: number; lastShown: number } | null {
    try {
      const saved = storage.getItem(TUTORIAL_KEY);
      if (!saved) return null;
      const state = JSON.parse(saved) as { step?: unknown; lastShown?: unknown };
      if (!Number.isInteger(state.step) || !Number.isInteger(state.lastShown)) return null;
      const step = state.step as number;
      const lastShown = state.lastShown as number;
      return step >= 0 && step <= 6 && lastShown >= 0 && lastShown <= 6 ? { step, lastShown } : null;
    } catch { return null; }
  }

  static clear(storage: Storage = localStorage): void {
    try { storage.removeItem(SAVE_KEY); storage.removeItem(TUTORIAL_KEY); } catch { /* Storage may be unavailable. */ }
  }
}
