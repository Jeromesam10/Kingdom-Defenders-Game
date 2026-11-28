import type { Path } from './Path';
import { ENEMIES, type EnemyDef, type EnemyId } from './data/enemies';
import {
  MAX_TOWER_LEVEL,
  SELL_REFUND,
  TOWERS,
  type DamageType,
  type ProjectileKind,
  type TowerDef,
  type TowerId,
  type TowerStats,
} from './data/towers';

export type TargetPriority = 'first' | 'last' | 'strongest' | 'weakest' | 'closest';
export const PRIORITIES: TargetPriority[] = ['first', 'last', 'strongest', 'weakest', 'closest'];

let nextId = 1;
export const newId = (): number => nextId++;

// ------------------------------------------------------------------ Enemy
export class Enemy {
  uid = 0;
  def!: EnemyDef;
  hp = 0;
  maxHp = 0;
  baseSpeed = 0;
  path!: Path;
  pathIndex = 0;
  distance = 0;
  x = 0;
  y = 0;
  alive = false;
  waveIndex = 0;
  /** active slow: speed multiplier reduction (0..1) */
  slow = 0;
  slowTime = 0;
  freezeTime = 0;
  poisonDps = 0;
  poisonPct = 0;
  poisonTime = 0;
  poisonPlague = false;
  burnDps = 0;
  burnTime = 0;
  abilityTimer = 0;
  enraged = false;
  blockedBy: Soldier | null = null;
  /** lateral offset from the path centre so crowds don't stack perfectly */
  lane = 0;
  hitFlash = 0;

  get id(): EnemyId {
    return this.def.id;
  }
  get flying(): boolean {
    return !!this.def.flying;
  }
  get boss(): boolean {
    return !!this.def.boss;
  }

  reset(id: EnemyId, path: Path, pathIndex: number, hpMult: number, waveIndex: number, startDistance = 0): this {
    this.uid = newId();
    this.def = ENEMIES[id];
    this.maxHp = Math.round(this.def.hp * hpMult);
    this.hp = this.maxHp;
    this.baseSpeed = this.def.speed;
    this.path = path;
    this.pathIndex = pathIndex;
    this.distance = startDistance;
    this.alive = true;
    this.waveIndex = waveIndex;
    this.slow = 0;
    this.slowTime = 0;
    this.freezeTime = 0;
    this.poisonDps = 0;
    this.poisonPct = 0;
    this.poisonTime = 0;
    this.poisonPlague = false;
    this.burnDps = 0;
    this.burnTime = 0;
    this.abilityTimer = (this.def.abilityCooldown ?? 0) * 0.6;
    this.enraged = false;
    this.blockedBy = null;
    this.lane = 0;
    this.hitFlash = 0;
    const p = path.positionAt(startDistance);
    this.x = p.x;
    this.y = p.y;
    return this;
  }

  /** Current effective speed multiplier from status effects. */
  speedMultiplier(): number {
    if (this.freezeTime > 0) return 0;
    let m = 1 - (this.slowTime > 0 ? this.slow : 0);
    if (this.enraged) m *= 1.5;
    return Math.max(0, m);
  }

  applySlow(strength: number, duration: number): void {
    const s = this.boss ? strength * 0.5 : strength;
    if (s >= this.slow || this.slowTime <= 0) this.slow = s;
    this.slowTime = Math.max(this.slowTime, duration);
  }

  applyFreeze(duration: number): void {
    const d = this.boss ? duration * 0.4 : duration;
    this.freezeTime = Math.max(this.freezeTime, d);
  }

  applyPoison(dps: number, pct: number, duration: number, plague: boolean): void {
    if (dps >= this.poisonDps || this.poisonTime <= 0) {
      this.poisonDps = dps;
      this.poisonPct = this.boss ? pct * 0.3 : pct;
    }
    this.poisonTime = Math.max(this.poisonTime, duration);
    this.poisonPlague = this.poisonPlague || plague;
  }

  applyBurn(dps: number, duration: number): void {
    if (dps >= this.burnDps || this.burnTime <= 0) this.burnDps = dps;
    this.burnTime = Math.max(this.burnTime, duration);
  }

  /** Advance along the path. Returns true if the enemy reached the end. */
  move(dt: number): boolean {
    if (this.blockedBy) return false;
    this.distance += this.baseSpeed * this.speedMultiplier() * dt;
    const p = this.path.positionAt(this.distance);
    if (this.lane !== 0) {
      const dir = this.path.directionAt(this.distance);
      this.x = p.x - dir.y * this.lane;
      this.y = p.y + dir.x * this.lane;
    } else {
      this.x = p.x;
      this.y = p.y;
    }
    return this.distance >= this.path.length;
  }

  /** 0..1 progress along its route */
  get progress(): number {
    return this.distance / this.path.length;
  }
}

// ------------------------------------------------------------------ Tower
export class Tower {
  readonly uid = newId();
  readonly def: TowerDef;
  level = 0;
  cooldown = 0;
  priority: TargetPriority = 'first';
  target: Enemy | null = null;
  invested: number;
  disabledTime = 0;
  kills = 0;
  damageDealt = 0;
  angle = -Math.PI / 2;

  constructor(
    public readonly type: TowerId,
    public readonly cx: number,
    public readonly cy: number,
    public readonly x: number,
    public readonly y: number,
    buildCost: number,
  ) {
    this.def = TOWERS[type];
    this.invested = buildCost;
  }

  get stats(): TowerStats {
    return this.def.levels[this.level].stats;
  }

  get levelName(): string {
    return this.def.levels[this.level].name;
  }

  get maxed(): boolean {
    return this.level >= MAX_TOWER_LEVEL;
  }

  /** Raw upgrade cost before discounts, or null if maxed. */
  baseUpgradeCost(): number | null {
    return this.maxed ? null : this.def.levels[this.level + 1].cost;
  }

  nextStats(): TowerStats | null {
    return this.maxed ? null : this.def.levels[this.level + 1].stats;
  }

  sellValue(): number {
    return Math.floor(this.invested * SELL_REFUND);
  }

  /** DPS estimate for UI. */
  dps(stats: TowerStats = this.stats): number {
    const hits = 1 + (stats.chains ?? 0) * 0.6 + (stats.pierce ?? 0) * 0.5;
    return stats.damage * stats.rate * hits + (stats.dot ?? 0);
  }
}

// ------------------------------------------------------------------ Projectile
export interface ProjectilePayload {
  damage: number;
  type: DamageType;
  splash: number;
  armorPen: number;
  magicPen: number;
  slow: number;
  slowDuration: number;
  dot: number;
  dotPct: number;
  dotDuration: number;
  freezeChance: number;
  critChance: number;
  critMult: number;
  execute: number;
  chains: number;
  pierce: number;
  cluster: number;
  plague: boolean;
  canHitAir: boolean;
}

export class Projectile {
  uid = 0;
  active = false;
  kind: ProjectileKind = 'arrow';
  x = 0;
  y = 0;
  /** last known target position */
  tx = 0;
  ty = 0;
  speed = 0;
  target: Enemy | null = null;
  tower: Tower | null = null;
  payload!: ProjectilePayload;
  hit: Set<number> = new Set();
  /** For arcing visuals: total flight and elapsed */
  flight = 0;
  elapsed = 0;
  sx = 0;
  sy = 0;
  angle = 0;

  reset(kind: ProjectileKind, x: number, y: number, target: Enemy, speed: number, tower: Tower | null, payload: ProjectilePayload): this {
    this.uid = newId();
    this.active = true;
    this.kind = kind;
    this.x = this.sx = x;
    this.y = this.sy = y;
    this.target = target;
    this.tx = target.x;
    this.ty = target.y;
    this.speed = speed;
    this.tower = tower;
    this.payload = payload;
    this.hit.clear();
    this.flight = Math.hypot(target.x - x, target.y - y) / speed;
    this.elapsed = 0;
    this.angle = Math.atan2(target.y - y, target.x - x);
    return this;
  }

  /**
   * Moves toward the target (homing while it lives). Returns true when it reaches its destination this step.
   */
  step(dt: number): boolean {
    if (this.target && this.target.alive) {
      this.tx = this.target.x;
      this.ty = this.target.y;
    }
    this.elapsed += dt;
    const dx = this.tx - this.x;
    const dy = this.ty - this.y;
    const d = Math.hypot(dx, dy);
    const stepLen = this.speed * dt;
    if (d <= stepLen || d < 4) {
      this.x = this.tx;
      this.y = this.ty;
      return true;
    }
    this.angle = Math.atan2(dy, dx);
    this.x += (dx / d) * stepLen;
    this.y += (dy / d) * stepLen;
    return false;
  }
}

/** Simple object pool. */
export class Pool<T> {
  private free: T[] = [];
  constructor(private readonly factory: () => T) {}
  acquire(): T {
    return this.free.pop() ?? this.factory();
  }
  release(obj: T): void {
    this.free.push(obj);
  }
  get available(): number {
    return this.free.length;
  }
}

// ------------------------------------------------------------------ Soldier
export class Soldier {
  readonly uid = newId();
  hp: number;
  alive = true;
  target: Enemy | null = null;
  attackAnim = 0;
  constructor(
    public x: number,
    public y: number,
    public readonly maxHp: number,
    public readonly dps: number,
    public time: number,
  ) {
    this.hp = maxHp;
  }
}
