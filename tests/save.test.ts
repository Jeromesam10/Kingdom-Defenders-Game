import { describe, expect, it } from 'vitest';
import { GameSession } from '../src/core/GameSession';
import { MAPS } from '../src/core/data/maps';
import {
  applyResult,
  availableStars,
  BACKUP_KEY,
  buyPerk,
  checkAchievements,
  defaultSave,
  isMapUnlocked,
  levelFromXp,
  MemoryStorage,
  SAVE_KEY,
  SAVE_VERSION,
  SaveSystem,
} from '../src/core/save';
import { makeSession } from './helpers';

describe('Save system', () => {
  it('saves and loads round-trip', () => {
    const storage = new MemoryStorage();
    const a = new SaveSystem(storage);
    a.data.profile.xp = 1234;
    a.data.campaign['green-valley'] = { completed: true, stars: 3, bestLives: 20 };
    a.data.settings.music = 0.2;
    a.data.endless['dark-forest'] = 17;
    expect(a.save()).toBe(true);
    const b = new SaveSystem(storage);
    expect(b.data.profile.xp).toBe(1234);
    expect(b.data.campaign['green-valley'].stars).toBe(3);
    expect(b.data.settings.music).toBe(0.2);
    expect(b.data.endless['dark-forest']).toBe(17);
    expect(b.data.version).toBe(SAVE_VERSION);
  });

  it('recovers from corrupted JSON and keeps a backup', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, '{"profile": {"xp": 50,,, broken');
    const s = new SaveSystem(storage);
    expect(s.recoveredFromCorruption).toBe(true);
    expect(s.data).toEqual({ ...defaultSave(), profile: { ...s.data.profile } });
    expect(storage.getItem(BACKUP_KEY)).toContain('broken');
  });

  it('repairs invalid values instead of crashing', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      SAVE_KEY,
      JSON.stringify({
        version: 2,
        profile: { xp: -50 },
        campaign: { 'green-valley': { completed: 'yes', stars: 99 }, 'fake-map': { completed: true } },
        settings: { music: 7, sfx: 'loud' },
        perks: { gold: 99 },
      }),
    );
    const s = new SaveSystem(storage);
    expect(s.data.profile.xp).toBe(0);
    expect(s.data.campaign['green-valley'].stars).toBe(3);
    expect(s.data.campaign['green-valley'].completed).toBe(false);
    expect(s.data.campaign['fake-map']).toBeUndefined();
    expect(s.data.settings.music).toBe(1);
    expect(s.data.settings.sfx).toBe(defaultSave().settings.sfx);
    expect(s.data.perks.gold).toBe(3);
  });

  it('migrates version 1 saves', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, JSON.stringify({ version: 1, completedMaps: ['green-valley'], xp: 500 }));
    const s = new SaveSystem(storage);
    expect(s.data.campaign['green-valley'].completed).toBe(true);
    expect(s.data.profile.xp).toBe(500);
  });

  it('reset wipes progress but keeps settings', () => {
    const storage = new MemoryStorage();
    const s = new SaveSystem(storage);
    s.data.profile.xp = 999;
    s.data.settings.sfx = 0.1;
    s.reset();
    const again = new SaveSystem(storage);
    expect(again.data.profile.xp).toBe(0);
    expect(again.data.settings.sfx).toBe(0.1);
  });

  it('works without storage (private mode)', () => {
    const s = new SaveSystem(null);
    expect(s.save()).toBe(false);
    expect(s.data.version).toBe(SAVE_VERSION);
  });
});

describe('Progression', () => {
  it('unlocks maps in order', () => {
    const save = defaultSave();
    expect(isMapUnlocked(save, 0)).toBe(true);
    expect(isMapUnlocked(save, 1)).toBe(false);
    save.campaign[MAPS[0].id] = { completed: true, stars: 2, bestLives: 15 };
    expect(isMapUnlocked(save, 1)).toBe(true);
    expect(isMapUnlocked(save, 2)).toBe(false);
  });

  it('computes levels from XP', () => {
    expect(levelFromXp(0).level).toBe(1);
    const l = levelFromXp(5000);
    expect(l.level).toBeGreaterThan(3);
    expect(l.current).toBeLessThan(l.needed);
  });

  it('applies a campaign victory: completion, stars, xp', () => {
    const save = defaultSave();
    const s = makeSession(0);
    s.stats.kills = 120;
    const result = { ...s.result(), victory: true, stars: 3, wavesCompleted: 20, livesLeft: 20, perfect: true };
    const r = applyResult(save, result, s.stats);
    expect(save.campaign['green-valley'].completed).toBe(true);
    expect(save.campaign['green-valley'].stars).toBe(3);
    expect(r.newlyCompleted).toBe(true);
    expect(r.xp).toBeGreaterThan(500);
    expect(r.achievements).toContain('perfect_defense');
    expect(isMapUnlocked(save, 1)).toBe(true);
    // replaying with fewer stars keeps the best
    applyResult(save, { ...result, stars: 1, perfect: false }, s.stats);
    expect(save.campaign['green-valley'].stars).toBe(3);
  });

  it('records endless high scores', () => {
    const save = defaultSave();
    const s = makeSession(0, 'endless');
    applyResult(save, { ...s.result(), wavesCompleted: 12 }, s.stats);
    expect(save.endless['green-valley']).toBe(12);
    applyResult(save, { ...s.result(), wavesCompleted: 8 }, s.stats);
    expect(save.endless['green-valley']).toBe(12);
  });

  it('spends stars on perks and perks change the next match', () => {
    const save = defaultSave();
    expect(buyPerk(save, 'gold')).toBe(false);
    save.campaign['green-valley'] = { completed: true, stars: 3, bestLives: 20 };
    expect(availableStars(save)).toBe(3);
    expect(buyPerk(save, 'gold')).toBe(true);
    expect(buyPerk(save, 'gold')).toBe(true);
    expect(availableStars(save)).toBe(0);
    expect(buyPerk(save, 'gold')).toBe(false);
    const base = makeSession(0).gold;
    const boosted = new GameSession({ map: MAPS[0], mode: 'campaign', perks: save.perks });
    expect(boosted.gold).toBe(base + 80);
  });

  it('unlocks achievements once', () => {
    const save = defaultSave();
    const s = makeSession(0);
    s.stats.kills = 1;
    expect(checkAchievements(save, s.stats, 2500, 1)).toEqual(expect.arrayContaining(['first_blood', 'economy_expert']));
    expect(checkAchievements(save, s.stats, 2500, 1)).toEqual([]);
    expect(save.profile.xp).toBeGreaterThan(0);
  });
});
