import { GameSession, type GameMode } from '../src/core/GameSession';
import { MAPS } from '../src/core/data/maps';
import type { ChallengeDef } from '../src/core/data/meta';
import type { TowerId } from '../src/core/data/towers';
import { PlacementGrid } from '../src/core/systems';

export function makeSession(mapIndex = 0, mode: GameMode = 'campaign', challenge?: ChallengeDef): GameSession {
  return new GameSession({ map: MAPS[mapIndex], mode, challenge, firstDelay: 5 });
}

/** Run the simulation for `seconds` of game time. */
export function run(s: GameSession, seconds: number, step = 1 / 30): void {
  for (let t = 0; t < seconds && s.state === 'playing'; t += step) s.update(step);
}

/** Finds a buildable cell close to the path (sorted by distance). */
export function cellsNearPath(s: GameSession, maxDist = 110): { cx: number; cy: number; d: number }[] {
  const out: { cx: number; cy: number; d: number }[] = [];
  for (const c of s.grid.buildableCells()) {
    const center = PlacementGrid.center(c.cx, c.cy);
    const d = Math.min(...s.paths.map((p) => p.distanceTo(center)));
    if (d <= maxDist) out.push({ ...c, d });
  }
  return out.sort((a, b) => a.d - b.d);
}

const coverageCache = new WeakMap<GameSession, Map<number, number>>();

/** How much road a tower at this cell would cover (samples every 20px on all routes). */
export function coverage(s: GameSession, cx: number, cy: number, range = 130): number {
  let cache = coverageCache.get(s);
  if (!cache) coverageCache.set(s, (cache = new Map()));
  const key = cy * 100 + cx;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const c = PlacementGrid.center(cx, cy);
  let n = 0;
  for (const p of s.paths) {
    for (let d = 0; d < p.length; d += 20) {
      const q = p.positionAt(d);
      if (Math.hypot(q.x - c.x, q.y - c.y) <= range) n++;
    }
  }
  cache.set(key, n);
  return n;
}

/**
 * A simple bot: builds a mix of towers on high-coverage cells and upgrades them.
 * Used to check that maps are winnable with reasonable play.
 */
export function botStep(s: GameSession, mix: TowerId[], maxTowers = 18): void {
  const nextType = mix[s.towers.length % mix.length];
  const wantBuild = s.towers.length < maxTowers && (s.towers.length < 6 || s.towers.every((t) => t.level >= 2));
  if (wantBuild && s.gold >= s.towerCost(nextType)) {
    let best: { cx: number; cy: number } | null = null;
    let bestScore = -1;
    for (const c of s.grid.buildableCells()) {
      if (!s.grid.canPlace(c.cx, c.cy)) continue;
      const score = coverage(s, c.cx, c.cy);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (best) s.placeTower(nextType, best.cx, best.cy);
    return;
  }
  const upg = s.towers
    .filter((t) => !t.maxed)
    .sort((a, b) => (s.upgradeCost(a) ?? 1e9) - (s.upgradeCost(b) ?? 1e9))[0];
  if (upg && s.gold >= (s.upgradeCost(upg) ?? Infinity)) s.upgradeTower(upg);
}
