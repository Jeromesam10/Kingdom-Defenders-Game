import type { Path } from './Path';
import { ABILITIES, type AbilityId } from './data/meta';
import type { MapDef } from './data/maps';
import type { WaveDef } from './data/waves';
import type { Enemy, TargetPriority } from './entities';
import { distToSegment, type Vec } from './math';

// ------------------------------------------------------------------ Targeting
export function canTarget(enemy: Enemy, canHitAir: boolean): boolean {
  return enemy.alive && (!enemy.flying || canHitAir);
}

export function inRange(x: number, y: number, range: number, e: Enemy): boolean {
  const dx = e.x - x;
  const dy = e.y - y;
  const r = range + e.def.size * 0.5;
  return dx * dx + dy * dy <= r * r;
}

/** Picks the best target for a tower given its priority. */
export function selectTarget(
  enemies: readonly Enemy[],
  x: number,
  y: number,
  range: number,
  canHitAir: boolean,
  priority: TargetPriority,
): Enemy | null {
  let best: Enemy | null = null;
  let bestScore = -Infinity;
  for (const e of enemies) {
    if (!canTarget(e, canHitAir) || !inRange(x, y, range, e)) continue;
    let score: number;
    switch (priority) {
      case 'first':
        score = e.progress;
        break;
      case 'last':
        score = -e.progress;
        break;
      case 'strongest':
        score = e.hp + e.progress * 0.001;
        break;
      case 'weakest':
        score = -e.hp + e.progress * 0.001;
        break;
      case 'closest':
        score = -Math.hypot(e.x - x, e.y - y);
        break;
    }
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

// ------------------------------------------------------------------ Economy
export class Economy {
  private _gold: number;
  totalEarned = 0;
  totalSpent = 0;
  constructor(startingGold: number) {
    this._gold = Math.max(0, Math.floor(startingGold));
  }
  get gold(): number {
    return this._gold;
  }
  canAfford(amount: number): boolean {
    return amount >= 0 && this._gold >= amount;
  }
  add(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const a = Math.floor(amount);
    this._gold += a;
    this.totalEarned += a;
  }
  /** Returns false (and changes nothing) if the purchase is not affordable. Gold can never go negative. */
  spend(amount: number): boolean {
    if (!Number.isFinite(amount) || amount < 0) return false;
    const a = Math.ceil(amount);
    if (this._gold < a) return false;
    this._gold -= a;
    this.totalSpent += a;
    return true;
  }
}

// ------------------------------------------------------------------ Placement grid
export const CELL = 40;
export const GRID_W = 32; // 1280 / 40
export const GRID_H = 18; // 720 / 40
export const PATH_WIDTH = 46;
/** Top/bottom UI bands where building is not allowed (game-space pixels). */
export const BUILD_TOP = 56;
export const BUILD_BOTTOM = 636;
/** HUD panels along the top edge; tower art extends ~70px above its cell so these columns need extra clearance. */
export const HUD_TOP_ZONES: { x0: number; x1: number; bottom: number }[] = [
  { x0: 0, x1: 450, bottom: 56 },
  { x0: 490, x1: 790, bottom: 84 },
  { x0: 1100, x1: 1280, bottom: 56 },
];

export type PlaceFail = 'bounds' | 'path' | 'castle' | 'terrain' | 'occupied' | 'crowded';

export class PlacementGrid {
  /** static terrain reason per cell (null = buildable) */
  private terrain: (PlaceFail | null)[] = [];
  private occupied = new Map<number, number>();

  constructor(
    private readonly paths: Path[],
    private readonly castle: Vec,
    private readonly map: Pick<MapDef, 'river' | 'pools'>,
    extraBlocked: Set<number> = new Set(),
  ) {
    for (let cy = 0; cy < GRID_H; cy++) {
      for (let cx = 0; cx < GRID_W; cx++) {
        this.terrain.push(this.computeTerrain(cx, cy, extraBlocked));
      }
    }
  }

  static key(cx: number, cy: number): number {
    return cy * GRID_W + cx;
  }

  static center(cx: number, cy: number): Vec {
    return { x: cx * CELL + CELL / 2, y: cy * CELL + CELL / 2 };
  }

  static cellAt(x: number, y: number): { cx: number; cy: number } {
    return { cx: Math.floor(x / CELL), cy: Math.floor(y / CELL) };
  }

  private computeTerrain(cx: number, cy: number, extra: Set<number>): PlaceFail | null {
    if (cx < 0 || cy < 0 || cx >= GRID_W || cy >= GRID_H) return 'bounds';
    const top = cy * CELL;
    const bottom = top + CELL;
    if (top < BUILD_TOP || bottom > BUILD_BOTTOM) return 'bounds';
    const c = PlacementGrid.center(cx, cy);
    for (const z of HUD_TOP_ZONES) if (c.x + 20 > z.x0 && c.x - 20 < z.x1 && c.y - 70 < z.bottom) return 'bounds';
    // castle footprint
    if (Math.abs(c.x - this.castle.x) < 90 && Math.abs(c.y - this.castle.y) < 85) return 'castle';
    for (const p of this.paths) if (p.distanceTo(c) < PATH_WIDTH / 2 + 16) return 'path';
    if (this.map.river) {
      const pts = this.map.river.points;
      for (let i = 0; i < pts.length - 1; i++) {
        if (distToSegment(c, pts[i], pts[i + 1]) < this.map.river.width / 2 + 14) return 'terrain';
      }
    }
    for (const pool of this.map.pools ?? []) {
      if (Math.hypot(c.x - pool.x, c.y - pool.y) < pool.r + 14) return 'terrain';
    }
    if (extra.has(PlacementGrid.key(cx, cy))) return 'terrain';
    return null;
  }

  terrainAt(cx: number, cy: number): PlaceFail | null {
    if (cx < 0 || cy < 0 || cx >= GRID_W || cy >= GRID_H) return 'bounds';
    return this.terrain[PlacementGrid.key(cx, cy)];
  }

  /** True if the cell is open terrain (ignores towers). */
  isBuildableTerrain(cx: number, cy: number): boolean {
    return this.terrainAt(cx, cy) === null;
  }

  check(cx: number, cy: number): PlaceFail | null {
    const t = this.terrainAt(cx, cy);
    if (t) return t;
    if (this.occupied.has(PlacementGrid.key(cx, cy))) return 'occupied';
    // towers need a one-cell gap so they never overlap visually
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && this.occupied.has(PlacementGrid.key(cx + dx, cy + dy))) return 'crowded';
    return null;
  }

  canPlace(cx: number, cy: number): boolean {
    return this.check(cx, cy) === null;
  }

  occupy(cx: number, cy: number, towerUid: number): void {
    this.occupied.set(PlacementGrid.key(cx, cy), towerUid);
  }

  free(cx: number, cy: number): void {
    this.occupied.delete(PlacementGrid.key(cx, cy));
  }

  /** All buildable terrain cells (for decoration & highlights). */
  buildableCells(): { cx: number; cy: number }[] {
    const out: { cx: number; cy: number }[] = [];
    for (let cy = 0; cy < GRID_H; cy++)
      for (let cx = 0; cx < GRID_W; cx++) if (this.terrain[PlacementGrid.key(cx, cy)] === null) out.push({ cx, cy });
    return out;
  }
}

// ------------------------------------------------------------------ Wave manager
export type WaveState = 'pre' | 'spawning' | 'countdown' | 'finished';

export interface SpawnRequest {
  enemy: WaveDef['groups'][number]['enemy'];
  route: 'ground' | 'air';
  pathIndex: number;
  waveIndex: number;
  hpMult: number;
}

interface QueueEntry {
  time: number;
  req: SpawnRequest;
}

export class WaveManager {
  state: WaveState = 'pre';
  /** number of waves started so far (current wave number, 1-based) */
  current = 0;
  countdown: number;
  private queue: QueueEntry[] = [];
  private queuePos = 0;
  private elapsed = 0;
  private alternate = 0;
  readonly spawnedPerWave: number[] = [];

  constructor(
    private readonly getWave: (index: number) => WaveDef,
    readonly total: number,
    private readonly pathCount: number,
    readonly firstDelay = 25,
    readonly betweenDelay = 16,
  ) {
    this.countdown = firstDelay;
  }

  get isInfinite(): boolean {
    return !Number.isFinite(this.total);
  }

  /** Can the player call the next wave right now? */
  canCallNext(): boolean {
    return this.state === 'pre' || this.state === 'countdown';
  }

  /** Gold bonus for calling the next wave early. */
  earlyBonus(): number {
    if (!this.canCallNext()) return 0;
    return Math.floor(this.countdown * 2.5);
  }

  /** Starts the next wave immediately. Returns the early bonus earned (0 if not allowed). */
  callNext(): number {
    if (!this.canCallNext()) return 0;
    const bonus = this.earlyBonus();
    this.startWave();
    return bonus;
  }

  waveDef(index: number): WaveDef {
    return this.getWave(index);
  }

  private startWave(): void {
    const index = this.current;
    const def = this.getWave(index);
    this.current++;
    this.queue = [];
    this.queuePos = 0;
    this.elapsed = 0;
    for (const g of def.groups) {
      for (let i = 0; i < g.count; i++) {
        let pathIndex = g.pathIndex;
        if (g.route === 'ground' && pathIndex < 0) pathIndex = this.alternate++ % this.pathCount;
        pathIndex = Math.min(Math.max(0, pathIndex), this.pathCount - 1);
        this.queue.push({
          time: g.delay + i * g.interval,
          req: { enemy: g.enemy, route: g.route, pathIndex, waveIndex: index, hpMult: def.hpMult },
        });
      }
    }
    this.queue.sort((a, b) => a.time - b.time);
    this.spawnedPerWave[index] = 0;
    this.state = 'spawning';
    this.onWaveStart?.(index, def);
  }

  onWaveStart?: (index: number, def: WaveDef) => void;
  onWaveSpawned?: (index: number) => void;

  /** Has wave `index` finished spawning all of its enemies? */
  spawnComplete(index: number): boolean {
    if (index < this.current - 1) return true;
    if (index === this.current - 1) return this.state !== 'spawning';
    return false;
  }

  /** Enemies still waiting to spawn in the current wave. */
  pendingSpawns(): number {
    return this.state === 'spawning' ? this.queue.length - this.queuePos : 0;
  }

  update(dt: number, spawn: (req: SpawnRequest) => void): void {
    switch (this.state) {
      case 'pre':
      case 'countdown':
        this.countdown -= dt;
        if (this.countdown <= 0) this.startWave();
        break;
      case 'spawning': {
        this.elapsed += dt;
        while (this.queuePos < this.queue.length && this.queue[this.queuePos].time <= this.elapsed) {
          const entry = this.queue[this.queuePos++];
          this.spawnedPerWave[entry.req.waveIndex]++;
          spawn(entry.req);
        }
        if (this.queuePos >= this.queue.length) {
          const idx = this.current - 1;
          if (this.current >= this.total) {
            this.state = 'finished';
          } else {
            this.state = 'countdown';
            this.countdown = this.betweenDelay;
          }
          this.onWaveSpawned?.(idx);
        }
        break;
      }
      case 'finished':
        break;
    }
  }
}

// ------------------------------------------------------------------ Abilities
export class AbilityManager {
  readonly cooldowns: Record<AbilityId, number> = { meteor: 0, heal: 0, freeze: 0, reinforce: 0 };
  constructor(readonly cooldownMult = 1, readonly enabled = true) {}

  maxCooldown(id: AbilityId): number {
    return ABILITIES[id].cooldown * this.cooldownMult;
  }

  ready(id: AbilityId): boolean {
    return this.enabled && this.cooldowns[id] <= 0;
  }

  canUse(id: AbilityId, gold: number): boolean {
    return this.ready(id) && gold >= ABILITIES[id].cost;
  }

  trigger(id: AbilityId): void {
    this.cooldowns[id] = this.maxCooldown(id);
  }

  update(dt: number): void {
    for (const k of Object.keys(this.cooldowns) as AbilityId[]) {
      if (this.cooldowns[k] > 0) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    }
  }
}
