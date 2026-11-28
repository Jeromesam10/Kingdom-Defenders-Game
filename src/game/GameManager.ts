import { SoundManager } from '../audio/SoundManager';
import { SaveSystem, type StorageLike } from '../core/save';

function safeStorage(): StorageLike | null {
  try {
    const k = '__kd_test__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Global singleton holding persistent data and audio. */
class GameManagerImpl {
  readonly saves = new SaveSystem(safeStorage());
  readonly sound = new SoundManager();

  constructor() {
    const s = this.saves.data.settings;
    this.sound.setVolumes(s.music, s.sfx, s.muted);
  }

  get save() {
    return this.saves.data;
  }

  get settings() {
    return this.saves.data.settings;
  }

  persist(): void {
    this.saves.save();
  }

  applyAudioSettings(): void {
    const s = this.settings;
    this.sound.setVolumes(s.music, s.sfx, s.muted);
  }
}

export const GameManager = new GameManagerImpl();
