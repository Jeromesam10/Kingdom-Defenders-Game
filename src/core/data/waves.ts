import { Rng } from '../rng';
import { ENEMIES, type EnemyId } from './enemies';
import type { MapDef } from './maps';

export interface SpawnGroup {
  enemy: EnemyId;
  count: number;
  /** seconds between spawns in this group */
  interval: number;
  /** seconds after wave start before the first spawn */
  delay: number;
  route: 'ground' | 'air';
  /** which ground path; -1 alternates between all paths */
  pathIndex: number;
}

export interface WaveDef {
  groups: SpawnGroup[];
  /** gold awarded when the wave is cleared */
  reward: number;
  hpMult: number;
  boss?: EnemyId;
}

export interface WaveGenConfig {
  pool: EnemyId[];
  airPool: EnemyId[];
  difficulty: number;
  pathCount: number;
  totalWaves: number;
  miniBoss?: EnemyId;
  boss?: EnemyId;
  seed: number;
  /** endless mode: bosses every 10 waves, rotating */
  endless?: boolean;
}

const BOSS_ROTATION: EnemyId[] = ['trollWarlord', 'lichKing', 'dragon'];

function intervalFor(id: EnemyId): number {
  const d = ENEMIES[id];
  if (d.boss) return 2;
  // faster/smaller enemies come in tighter streams
  return Math.max(0.45, Math.min(1.6, 50 / d.speed + d.size / 40));
}

/** Builds wave number n (1-based) deterministically. */
export function buildWave(n: number, cfg: WaveGenConfig): WaveDef {
  const rng = new Rng(cfg.seed * 7919 + n * 104729);
  const diff = cfg.difficulty;
  const budget = (34 + n * 26 + n * n * 2.1) * diff;
  const hpMult = 1 + (n - 1) * 0.055 * diff + (cfg.endless && n > 20 ? (n - 20) * 0.06 : 0);

  // Enemies unlock progressively through the pool.
  const unlocked = cfg.pool.filter((_, i) => n >= 1 + Math.round(i * 2.4));
  const groups: SpawnGroup[] = [];
  let remaining = budget;
  let delay = 0;

  const isFinal = !cfg.endless && n === cfg.totalWaves;
  const isMid = !cfg.endless && n === Math.round(cfg.totalWaves / 2);
  let boss: EnemyId | undefined;

  if (isFinal && cfg.boss) {
    boss = cfg.boss;
  } else if (isMid && cfg.miniBoss) {
    boss = cfg.miniBoss;
  } else if (cfg.endless && n % 10 === 0) {
    boss = BOSS_ROTATION[(n / 10 - 1) % BOSS_ROTATION.length];
  }

  // Bosses come after an escort; spend a share of budget on escorts.
  if (boss) remaining *= ENEMIES[boss].boss ? 0.45 : 0.7;

  const typesThisWave = Math.min(unlocked.length, n < 3 ? 1 : n < 8 ? 2 : 3);
  const chosen: EnemyId[] = [];
  // Always feature the newest unlocked enemy so players meet new foes.
  if (unlocked.length) chosen.push(unlocked[unlocked.length - 1]);
  while (chosen.length < typesThisWave) {
    const c = rng.pick(unlocked);
    if (!chosen.includes(c)) chosen.push(c);
    else if (unlocked.length <= chosen.length) break;
  }

  const airWave = cfg.airPool.length > 0 && n >= 6 && n % 4 === 2;
  if (airWave) {
    const air = rng.pick(cfg.airPool);
    const airBudget = remaining * 0.3;
    const count = Math.max(2, Math.min(14, Math.floor(airBudget / ENEMIES[air].threat)));
    groups.push({ enemy: air, count, interval: intervalFor(air) * 1.1, delay: 4, route: 'air', pathIndex: 0 });
    remaining -= count * ENEMIES[air].threat;
  }

  chosen.forEach((id, idx) => {
    const share = idx === chosen.length - 1 ? remaining : remaining * (0.5 + rng.next() * 0.2);
    const count = Math.max(1, Math.min(40, Math.floor(share / ENEMIES[id].threat)));
    const interval = intervalFor(id);
    groups.push({
      enemy: id,
      count,
      interval,
      delay,
      route: 'ground',
      pathIndex: cfg.pathCount > 1 ? (idx % 2 === 0 ? -1 : idx % cfg.pathCount) : 0,
    });
    remaining -= count * ENEMIES[id].threat;
    delay += Math.min(count * interval * 0.6, 10) + 1.5;
  });

  if (boss) {
    const bd = ENEMIES[boss];
    groups.push({ enemy: boss, count: 1, interval: 1, delay: delay + 3, route: bd.flying ? 'air' : 'ground', pathIndex: 0 });
  }

  return {
    groups,
    reward: Math.round(25 + n * 9),
    hpMult,
    boss,
  };
}

export function generateCampaignWaves(map: MapDef, waveCountOverride?: number): WaveDef[] {
  const total = waveCountOverride ?? map.waveCount;
  const cfg: WaveGenConfig = {
    pool: map.enemyPool,
    airPool: map.airPool,
    difficulty: map.difficultyMult,
    pathCount: map.paths.length,
    totalWaves: total,
    miniBoss: map.miniBoss,
    boss: map.boss,
    seed: map.seed,
  };
  const waves: WaveDef[] = [];
  for (let n = 1; n <= total; n++) waves.push(buildWave(n, cfg));
  return waves;
}

export function endlessConfig(map: MapDef): WaveGenConfig {
  return {
    pool: ['goblin', 'skeleton', 'orc', 'wolf', 'knight', 'darkMage', 'troll', 'demon'],
    airPool: ['wyvern'],
    difficulty: map.difficultyMult,
    pathCount: map.paths.length,
    totalWaves: Infinity,
    seed: map.seed + 99,
    endless: true,
  };
}

export function countWaveEnemies(w: WaveDef): number {
  return w.groups.reduce((s, g) => s + g.count, 0);
}
