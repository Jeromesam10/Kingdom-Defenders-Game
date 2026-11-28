import type { SessionResult, SessionStats } from './GameSession';
import { MAPS } from './data/maps';
import { ACHIEVEMENTS, CHALLENGES, PERK_ORDER, PERKS, type PerkId, type PerkLevels } from './data/meta';

export const SAVE_VERSION = 2;
export const SAVE_KEY = 'kingdom-defenders.save';
export const BACKUP_KEY = 'kingdom-defenders.save.corrupt';

export interface Settings {
  music: number;
  sfx: number;
  muted: boolean;
  damageNumbers: boolean;
  screenShake: boolean;
}

export interface MapProgress {
  completed: boolean;
  stars: number;
  bestLives: number;
}

export interface SaveData {
  version: number;
  profile: { name: string; xp: number; createdAt: number };
  campaign: Record<string, MapProgress>;
  endless: Record<string, number>;
  challenges: Record<string, boolean>;
  achievements: Record<string, number>;
  seenEnemies: string[];
  perks: PerkLevels;
  stats: {
    totalKills: number;
    bossKills: number;
    towersBuilt: number;
    gamesPlayed: number;
    gamesWon: number;
    goldEarned: number;
  };
  settings: Settings;
  lastMap: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryStorage implements StorageLike {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    profile: { name: 'Commander', xp: 0, createdAt: Date.now() },
    campaign: {},
    endless: {},
    challenges: {},
    achievements: {},
    seenEnemies: [],
    perks: { gold: 0, lives: 0, discount: 0, cooldown: 0 },
    stats: { totalKills: 0, bossKills: 0, towersBuilt: 0, gamesPlayed: 0, gamesWon: 0, goldEarned: 0 },
    settings: { music: 0.5, sfx: 0.7, muted: false, damageNumbers: true, screenShake: true },
    lastMap: MAPS[0].id,
  };
}

const num = (v: unknown, def: number, min = -Infinity, max = Infinity): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
const bool = (v: unknown, def: boolean): boolean => (typeof v === 'boolean' ? v : def);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Validates and repairs arbitrary parsed data into a well-formed SaveData. */
export function sanitize(raw: unknown): SaveData {
  const d = defaultSave();
  const r = obj(raw);
  const profile = obj(r.profile);
  d.profile.name = typeof profile.name === 'string' && profile.name.length < 40 ? profile.name : d.profile.name;
  d.profile.xp = num(profile.xp, 0, 0);
  d.profile.createdAt = num(profile.createdAt, d.profile.createdAt);

  const campaign = obj(r.campaign);
  for (const m of MAPS) {
    const p = obj(campaign[m.id]);
    if (Object.keys(p).length) {
      d.campaign[m.id] = {
        completed: bool(p.completed, false),
        stars: Math.round(num(p.stars, 0, 0, 3)),
        bestLives: num(p.bestLives, 0, 0),
      };
    }
  }
  const endless = obj(r.endless);
  for (const m of MAPS) if (endless[m.id] !== undefined) d.endless[m.id] = Math.floor(num(endless[m.id], 0, 0));
  const ch = obj(r.challenges);
  for (const c of CHALLENGES) if (ch[c.id] !== undefined) d.challenges[c.id] = bool(ch[c.id], false);
  const ach = obj(r.achievements);
  for (const a of ACHIEVEMENTS) if (ach[a.id] !== undefined) d.achievements[a.id] = num(ach[a.id], Date.now());
  if (Array.isArray(r.seenEnemies)) d.seenEnemies = r.seenEnemies.filter((x): x is string => typeof x === 'string');
  const perks = obj(r.perks);
  for (const k of PERK_ORDER) d.perks[k] = Math.round(num(perks[k], 0, 0, PERKS[k].costs.length));
  const stats = obj(r.stats);
  for (const k of Object.keys(d.stats) as (keyof SaveData['stats'])[]) d.stats[k] = num(stats[k], 0, 0);
  const s = obj(r.settings);
  d.settings = {
    music: num(s.music, d.settings.music, 0, 1),
    sfx: num(s.sfx, d.settings.sfx, 0, 1),
    muted: bool(s.muted, false),
    damageNumbers: bool(s.damageNumbers, true),
    screenShake: bool(s.screenShake, true),
  };
  if (typeof r.lastMap === 'string' && MAPS.some((m) => m.id === r.lastMap)) d.lastMap = r.lastMap;
  return d;
}

/** Upgrades older save formats to the current version. */
export function migrate(raw: Record<string, unknown>): Record<string, unknown> {
  const version = typeof raw.version === 'number' ? raw.version : 1;
  const out = { ...raw };
  if (version < 2) {
    // v1 stored completed maps as an array of ids and xp at the top level
    if (Array.isArray(raw.completedMaps)) {
      const campaign: Record<string, MapProgress> = {};
      for (const id of raw.completedMaps) if (typeof id === 'string') campaign[id] = { completed: true, stars: 1, bestLives: 0 };
      out.campaign = campaign;
    }
    if (typeof raw.xp === 'number') out.profile = { name: 'Commander', xp: raw.xp, createdAt: Date.now() };
  }
  out.version = SAVE_VERSION;
  return out;
}

export class SaveSystem {
  data: SaveData;
  /** set when the stored save could not be read and was reset */
  recoveredFromCorruption = false;

  constructor(private readonly storage: StorageLike | null) {
    this.data = this.load();
  }

  load(): SaveData {
    if (!this.storage) return defaultSave();
    let text: string | null = null;
    try {
      text = this.storage.getItem(SAVE_KEY);
    } catch {
      return defaultSave();
    }
    if (!text) return defaultSave();
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bad shape');
      return sanitize(migrate(parsed as Record<string, unknown>));
    } catch {
      // keep a copy of the broken data for debugging, then start fresh
      try {
        this.storage.setItem(BACKUP_KEY, text);
      } catch {
        /* ignore */
      }
      this.recoveredFromCorruption = true;
      return defaultSave();
    }
  }

  save(): boolean {
    if (!this.storage) return false;
    try {
      this.data.version = SAVE_VERSION;
      this.storage.setItem(SAVE_KEY, JSON.stringify(this.data));
      return true;
    } catch {
      return false;
    }
  }

  /** Wipes progress but keeps settings. */
  reset(): void {
    const settings = this.data.settings;
    this.data = defaultSave();
    this.data.settings = settings;
    this.save();
  }
}

// ------------------------------------------------------------------ Progression helpers

/** Total XP needed to reach `level` (level 1 = 0 XP). */
export function xpForLevel(level: number): number {
  return Math.round(150 * (level - 1) * level * 0.5 + 100 * (level - 1));
}

export function levelFromXp(xp: number): { level: number; current: number; needed: number } {
  let level = 1;
  while (xp >= xpForLevel(level + 1) && level < 99) level++;
  const base = xpForLevel(level);
  return { level, current: xp - base, needed: xpForLevel(level + 1) - base };
}

export function isMapUnlocked(save: SaveData, index: number): boolean {
  if (index <= 0) return true;
  const prev = MAPS[index - 1];
  return !!save.campaign[prev.id]?.completed;
}

export function totalStars(save: SaveData): number {
  return Object.values(save.campaign).reduce((s, p) => s + p.stars, 0);
}

export function spentStars(save: SaveData): number {
  let spent = 0;
  for (const k of PERK_ORDER) for (let r = 0; r < save.perks[k]; r++) spent += PERKS[k].costs[r];
  return spent;
}

export function availableStars(save: SaveData): number {
  return totalStars(save) - spentStars(save);
}

export function buyPerk(save: SaveData, id: PerkId): boolean {
  const rank = save.perks[id];
  const def = PERKS[id];
  if (rank >= def.costs.length) return false;
  if (availableStars(save) < def.costs[rank]) return false;
  save.perks[id] = rank + 1;
  return true;
}

export function completedMapCount(save: SaveData): number {
  return MAPS.filter((m) => save.campaign[m.id]?.completed).length;
}

export function hasProgress(save: SaveData): boolean {
  return save.profile.xp > 0 || Object.keys(save.campaign).length > 0 || save.stats.gamesPlayed > 0;
}

/** Live achievement checks that can trigger mid-game. */
export function checkAchievements(save: SaveData, stats: SessionStats | null, gold: number, wave: number, mode?: string): string[] {
  const unlocked: string[] = [];
  const has = (id: string) => save.achievements[id] !== undefined;
  const totalKills = save.stats.totalKills + (stats?.kills ?? 0);
  const tests: Record<string, boolean> = {
    first_blood: totalKills >= 1,
    tower_master: !!stats?.maxLevelTower,
    boss_slayer: save.stats.bossKills + (stats?.bossesKilled ?? 0) >= 1,
    wave_survivor: (stats?.wavesCleared ?? 0) >= 20,
    economy_expert: gold >= 2000,
    no_escape: totalKills >= 1000,
    kingdom_guardian: completedMapCount(save) >= 3,
    endless_champion: mode === 'endless' && wave >= 30,
    campaign_hero: completedMapCount(save) >= MAPS.length,
    architect: (stats?.towerTypesBuilt.size ?? 0) >= 8,
    spellcaster: (stats?.abilitiesUsed.size ?? 0) >= 4,
  };
  for (const [id, ok] of Object.entries(tests)) {
    if (ok && !has(id)) {
      save.achievements[id] = Date.now();
      save.profile.xp += ACHIEVEMENTS.find((a) => a.id === id)?.xp ?? 0;
      unlocked.push(id);
    }
  }
  return unlocked;
}

export interface MatchRewards {
  xp: number;
  newlyCompleted: boolean;
  newBest: boolean;
  achievements: string[];
  levelBefore: number;
  levelAfter: number;
}

/** Applies the outcome of a finished match to the save data. Does not persist. */
export function applyResult(save: SaveData, result: SessionResult, stats: SessionStats): MatchRewards {
  const levelBefore = levelFromXp(save.profile.xp).level;
  let xp = stats.kills + result.wavesCompleted * 10 + stats.bossesKilled * 50;
  let newlyCompleted = false;
  let newBest = false;

  save.stats.gamesPlayed++;
  save.stats.totalKills += stats.kills;
  save.stats.bossKills += stats.bossesKilled;
  save.stats.towersBuilt += stats.towersBuilt;
  save.stats.goldEarned += result.goldEarned;

  if (result.mode === 'campaign') {
    const prev = save.campaign[result.mapId] ?? { completed: false, stars: 0, bestLives: 0 };
    if (result.victory) {
      save.stats.gamesWon++;
      newlyCompleted = !prev.completed;
      xp += 200 + result.stars * 50;
      save.campaign[result.mapId] = {
        completed: true,
        stars: Math.max(prev.stars, result.stars),
        bestLives: Math.max(prev.bestLives, result.livesLeft),
      };
      newBest = result.stars > prev.stars;
    } else {
      save.campaign[result.mapId] = prev;
    }
  } else if (result.mode === 'endless') {
    const best = save.endless[result.mapId] ?? 0;
    if (result.wavesCompleted > best) {
      save.endless[result.mapId] = result.wavesCompleted;
      newBest = true;
    }
  } else if (result.mode === 'challenge' && result.challengeId) {
    if (result.victory) {
      save.stats.gamesWon++;
      newlyCompleted = !save.challenges[result.challengeId];
      save.challenges[result.challengeId] = true;
      xp += CHALLENGES.find((c) => c.id === result.challengeId)?.reward ?? 0;
    }
  }
  save.profile.xp += xp;

  const achievements: string[] = [];
  if (result.perfect && save.achievements.perfect_defense === undefined) {
    save.achievements.perfect_defense = Date.now();
    save.profile.xp += ACHIEVEMENTS.find((a) => a.id === 'perfect_defense')!.xp;
    achievements.push('perfect_defense');
  }
  // stats already folded into save.stats, so pass a zeroed copy to avoid double counting kills
  const statsCopy: SessionStats = { ...stats, kills: 0, bossesKilled: 0 };
  achievements.push(...checkAchievements(save, statsCopy, 0, result.wavesCompleted + 1, result.mode));

  return { xp, newlyCompleted, newBest, achievements, levelBefore, levelAfter: levelFromXp(save.profile.xp).level };
}
