import type { GameplaySimulation } from './GameplaySimulation';

const SAVE_KEY = 'status-blocked-campaign-v1';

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

  static clear(storage: Storage = localStorage): void {
    try { storage.removeItem(SAVE_KEY); } catch { /* Storage may be unavailable. */ }
  }
}
