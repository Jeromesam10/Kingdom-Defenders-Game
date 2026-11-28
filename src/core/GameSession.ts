import { computeDamage } from './damage';
import { ENEMIES, type EnemyId } from './data/enemies';
import type { MapDef } from './data/maps';
import {
  ABILITIES,
  FREEZE,
  HEAL_AMOUNT,
  METEOR,
  NO_PERKS,
  PERKS,
  REINFORCE,
  type AbilityId,
  type ChallengeDef,
  type PerkLevels,
} from './data/meta';
import { TOWER_ORDER, TOWERS, type TowerId } from './data/towers';
import { buildWave, endlessConfig, generateCampaignWaves, type WaveDef } from './data/waves';
import { Enemy, Pool, PRIORITIES, Projectile, Soldier, Tower, type ProjectilePayload } from './entities';
import { Emitter } from './events';
import { generateDecor, type Decor } from './mapgen';
import { Path } from './Path';
import { Rng } from './rng';
import {
  AbilityManager,
  canTarget,
  Economy,
  PlacementGrid,
  selectTarget,
  WaveManager,
  type PlaceFail,
  type SpawnRequest,
} from './systems';

export type GameMode = 'campaign' | 'endless' | 'challenge';
export type SessionState = 'playing' | 'victory' | 'defeat';

export interface SessionOptions {
  map: MapDef;
  mode: GameMode;
  challenge?: ChallengeDef;
  perks?: PerkLevels;
  /** override first-wave countdown (tests) */
  firstDelay?: number;
  seed?: number;
}

export interface SessionStats {
  kills: number;
  leaks: number;
  bossesKilled: number;
  towersBuilt: number;
  upgrades: number;
  wavesCleared: number;
  maxGold: number;
  maxLevelTower: boolean;
  earlyCalls: number;
  abilitiesUsed: Set<AbilityId>;
  towerTypesBuilt: Set<TowerId>;
}

export interface SessionResult {
  victory: boolean;
  mode: GameMode;
  mapId: string;
  challengeId?: string;
  wavesCompleted: number;
  totalWaves: number;
  kills: number;
  goldEarned: number;
  livesLeft: number;
  maxLives: number;
  stars: number;
  perfect: boolean;
  bossesKilled: number;
}

export type BuildFail = PlaceFail | 'gold' | 'locked' | 'limit';

interface Pending {
  t: number;
  fn: () => void;
}

/**
 * The complete, renderer-independent game simulation for a single match.
 * Rendering code listens to `events` and reads entity state each frame.
 */
export class GameSession {
  readonly events = new Emitter();
  readonly map: MapDef;
  readonly mode: GameMode;
  readonly challenge?: ChallengeDef;
  readonly paths: Path[];
  readonly airPath: Path;
  readonly grid: PlacementGrid;
  readonly decor: Decor[];
  readonly economy: Economy;
  readonly abilities: AbilityManager;
  readonly waves: WaveManager;
  readonly allowedTowers: TowerId[];
  readonly maxTowers: number;
  readonly costMult: number;
  readonly noSelling: boolean;

  lives: number;
  readonly maxLives: number;
  towers: Tower[] = [];
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  soldiers: Soldier[] = [];
  state: SessionState = 'playing';
  time = 0;
  readonly stats: SessionStats = {
    kills: 0,
    leaks: 0,
    bossesKilled: 0,
    towersBuilt: 0,
    upgrades: 0,
    wavesCleared: 0,
    maxGold: 0,
    maxLevelTower: false,
    earlyCalls: 0,
    abilitiesUsed: new Set(),
    towerTypesBuilt: new Set(),
  };

  private readonly rng: Rng;
  private readonly enemyPool = new Pool(() => new Enemy());
  private readonly projectilePool = new Pool(() => new Projectile());
  private waveAlive: number[] = [];
  private waveClearedFlags: boolean[] = [];
  private pending: Pending[] = [];
  private readonly campaignWaves: WaveDef[] | null;

  constructor(opts: SessionOptions) {
    const { map, mode, challenge } = opts;
    const perks = opts.perks ?? NO_PERKS;
    this.map = map;
    this.mode = mode;
    this.challenge = challenge;
    this.rng = new Rng(opts.seed ?? map.seed + 17);

    this.paths = map.paths.map((p) => new Path(p));
    this.airPath = new Path(map.airPath);
    const baseGrid = new PlacementGrid(this.paths, map.castle, map);
    const { blocked, decor } = generateDecor(map, baseGrid, this.paths);
    this.grid = new PlacementGrid(this.paths, map.castle, map, blocked);
    this.decor = decor;

    const usePerks = mode !== 'challenge';
    const startGold = challenge ? challenge.startingGold : map.startingGold + (usePerks ? perks.gold * PERKS.gold.perRank : 0);
    this.economy = new Economy(startGold);
    this.maxLives = challenge ? challenge.lives : map.lives + (usePerks ? perks.lives * PERKS.lives.perRank : 0);
    this.lives = this.maxLives;
    this.costMult = usePerks ? 1 - perks.discount * PERKS.discount.perRank : 1;
    this.abilities = new AbilityManager(usePerks ? 1 - perks.cooldown * PERKS.cooldown.perRank : 1, !challenge?.noAbilities);
    this.allowedTowers = challenge?.allowedTowers ?? TOWER_ORDER.slice();
    this.maxTowers = challenge?.maxTowers ?? Infinity;
    this.noSelling = !!challenge?.noSelling;

    const firstDelay = opts.firstDelay ?? 30;
    if (mode === 'endless') {
      const cfg = endlessConfig(map);
      this.campaignWaves = null;
      this.waves = new WaveManager((i) => buildWave(i + 1, cfg), Infinity, this.paths.length, firstDelay, 14);
    } else {
      this.campaignWaves = generateCampaignWaves(map, challenge?.waveCount);
      const list = this.campaignWaves;
      this.waves = new WaveManager((i) => list[i], list.length, this.paths.length, firstDelay, 16);
    }
    this.waves.onWaveStart = (index, def) => {
      this.events.emit('waveStart', index + 1, def);
    };
    this.stats.maxGold = this.economy.gold;
  }

  // ------------------------------------------------------------------ queries
  get gold(): number {
    return this.economy.gold;
  }

  get waveNumber(): number {
    return this.waves.current;
  }

  get totalWaves(): number {
    return this.waves.total;
  }

  /** Enemies on the field plus those still waiting to spawn this wave. */
  get remainingEnemies(): number {
    return this.enemies.length + this.waves.pendingSpawns();
  }

  towerCost(type: TowerId): number {
    return Math.round(TOWERS[type].levels[0].cost * this.costMult);
  }

  upgradeCost(t: Tower): number | null {
    const base = t.baseUpgradeCost();
    return base === null ? null : Math.round(base * this.costMult);
  }

  isTowerAllowed(type: TowerId): boolean {
    return this.allowedTowers.includes(type);
  }

  /** Why a tower can't be built at the cell (null = OK). */
  checkBuild(type: TowerId, cx: number, cy: number): BuildFail | null {
    if (!this.isTowerAllowed(type)) return 'locked';
    if (this.towers.length >= this.maxTowers) return 'limit';
    const cell = this.grid.check(cx, cy);
    if (cell) return cell;
    if (!this.economy.canAfford(this.towerCost(type))) return 'gold';
    return null;
  }

  towerAt(cx: number, cy: number): Tower | undefined {
    return this.towers.find((t) => t.cx === cx && t.cy === cy);
  }

  // ------------------------------------------------------------------ player actions
  placeTower(type: TowerId, cx: number, cy: number): { ok: true; tower: Tower } | { ok: false; reason: BuildFail } {
    if (this.state !== 'playing') return { ok: false, reason: 'locked' };
    const fail = this.checkBuild(type, cx, cy);
    if (fail) return { ok: false, reason: fail };
    const cost = this.towerCost(type);
    if (!this.economy.spend(cost)) return { ok: false, reason: 'gold' };
    const c = PlacementGrid.center(cx, cy);
    const tower = new Tower(type, cx, cy, c.x, c.y, cost);
    this.towers.push(tower);
    this.grid.occupy(cx, cy, tower.uid);
    this.stats.towersBuilt++;
    this.stats.towerTypesBuilt.add(type);
    this.events.emit('towerPlaced', tower);
    return { ok: true, tower };
  }

  upgradeTower(t: Tower): boolean {
    if (this.state !== 'playing' || !this.towers.includes(t)) return false;
    const cost = this.upgradeCost(t);
    if (cost === null || !this.economy.spend(cost)) return false;
    t.level++;
    t.invested += cost;
    this.stats.upgrades++;
    if (t.maxed) this.stats.maxLevelTower = true;
    this.events.emit('towerUpgraded', t);
    return true;
  }

  sellTower(t: Tower): boolean {
    if (this.noSelling || this.state !== 'playing') return false;
    const idx = this.towers.indexOf(t);
    if (idx < 0) return false;
    this.towers.splice(idx, 1);
    this.grid.free(t.cx, t.cy);
    const value = t.sellValue();
    this.economy.add(value);
    this.events.emit('towerSold', t, value);
    return true;
  }

  cyclePriority(t: Tower): void {
    t.priority = PRIORITIES[(PRIORITIES.indexOf(t.priority) + 1) % PRIORITIES.length];
  }

  /** Start the next wave now. Returns bonus gold earned, or -1 if not allowed. */
  callNextWave(): number {
    if (this.state !== 'playing' || !this.waves.canCallNext()) return -1;
    const early = this.waves.current > 0 || this.waves.state === 'pre';
    const bonus = this.waves.callNext();
    if (bonus > 0 && early) {
      this.economy.add(bonus);
      this.stats.earlyCalls++;
    }
    this.events.emit('earlyCall', bonus);
    return bonus;
  }

  useAbility(id: AbilityId, x = 0, y = 0): { ok: boolean; reason?: string } {
    if (this.state !== 'playing') return { ok: false, reason: 'over' };
    if (!this.abilities.enabled) return { ok: false, reason: 'disabled' };
    if (!this.abilities.ready(id)) return { ok: false, reason: 'cooldown' };
    const def = ABILITIES[id];
    if (!this.economy.canAfford(def.cost)) return { ok: false, reason: 'gold' };

    let reinforcePoint: { path: Path; along: number } | null = null;
    if (id === 'heal' && this.lives >= this.maxLives) return { ok: false, reason: 'full' };
    if (id === 'reinforce') {
      let best: { path: Path; along: number; distance: number } | null = null;
      for (const p of this.paths) {
        const c = p.closestPoint({ x, y });
        if (!best || c.distance < best.distance) best = { path: p, along: c.along, distance: c.distance };
      }
      if (!best || best.distance > REINFORCE.maxPathDistance) return { ok: false, reason: 'path' };
      reinforcePoint = best;
    }

    this.economy.spend(def.cost);
    this.abilities.trigger(id);
    this.stats.abilitiesUsed.add(id);

    switch (id) {
      case 'meteor':
        this.events.emit('abilityUsed', id, x, y);
        this.schedule(METEOR.delay, () => {
          for (const e of this.enemies) {
            if (!e.alive) continue;
            if (Math.hypot(e.x - x, e.y - y) <= METEOR.radius + e.def.size * 0.5) {
              this.damage(e, METEOR.damage, 'true', 0, 0, null, false, false);
              if (e.alive) e.applyBurn(15, 3);
            }
          }
          this.events.emit('explosion', x, y, METEOR.radius, 'meteor');
        });
        break;
      case 'heal':
        this.lives = Math.min(this.maxLives, this.lives + HEAL_AMOUNT);
        this.events.emit('abilityUsed', id, x, y);
        break;
      case 'freeze':
        for (const e of this.enemies) {
          if (!e.alive) continue;
          e.freezeTime = Math.max(e.freezeTime, e.boss ? FREEZE.bossDuration : FREEZE.duration);
        }
        this.events.emit('abilityUsed', id, x, y);
        break;
      case 'reinforce': {
        const { path, along } = reinforcePoint!;
        const spawned: Soldier[] = [];
        for (let i = 0; i < REINFORCE.count; i++) {
          const pos = path.positionAt(Math.max(0, along + (i - 1) * 24));
          const s = new Soldier(pos.x + (i - 1) * 3, pos.y + (i % 2 === 0 ? -6 : 6), REINFORCE.hp, REINFORCE.dps, REINFORCE.duration);
          this.soldiers.push(s);
          spawned.push(s);
        }
        this.events.emit('abilityUsed', id, x, y, spawned);
        break;
      }
    }
    return { ok: true };
  }

  // ------------------------------------------------------------------ simulation
  update(dt: number): void {
    if (this.state !== 'playing') return;
    let remaining = Math.min(dt, 0.25);
    while (remaining > 1e-6 && this.state === 'playing') {
      const step = Math.min(remaining, 1 / 60);
      this.tick(step);
      remaining -= step;
    }
  }

  private schedule(delay: number, fn: () => void): void {
    this.pending.push({ t: this.time + delay, fn });
  }

  private tick(dt: number): void {
    this.time += dt;
    this.waves.update(dt, (req) => this.spawnEnemy(req));
    this.abilities.update(dt);

    if (this.pending.length) {
      const due = this.pending.filter((p) => p.t <= this.time);
      if (due.length) {
        this.pending = this.pending.filter((p) => p.t > this.time);
        for (const p of due) p.fn();
      }
    }

    this.updateEnemies(dt);
    this.updateSoldiers(dt);
    this.updateTowers(dt);
    this.updateProjectiles(dt);
    this.cleanup();

    if (this.economy.gold > this.stats.maxGold) this.stats.maxGold = this.economy.gold;
    this.checkWaves();
    this.checkEnd();
  }

  spawnEnemy(req: SpawnRequest | { enemy: EnemyId; route: 'ground' | 'air'; pathIndex: number; waveIndex: number; hpMult: number }, startDistance = 0): Enemy {
    const path = req.route === 'air' ? this.airPath : this.paths[req.pathIndex] ?? this.paths[0];
    // Bosses scale more gently with wave HP multipliers so the fight stays about mechanics.
    const hpMult = ENEMIES[req.enemy].boss ? 1 + (req.hpMult - 1) * 0.35 : req.hpMult;
    const e = this.enemyPool.acquire().reset(req.enemy, path, req.route === 'air' ? -1 : req.pathIndex, hpMult, req.waveIndex, startDistance);
    if (!e.flying && !e.boss) e.lane = this.rng.range(-9, 9);
    this.enemies.push(e);
    this.waveAlive[req.waveIndex] = (this.waveAlive[req.waveIndex] ?? 0) + 1;
    this.events.emit('enemySpawn', e);
    if (e.boss) this.events.emit('bossSpawn', e);
    return e;
  }

  private updateEnemies(dt: number): void {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.slowTime > 0) e.slowTime -= dt;
      if (e.freezeTime > 0) e.freezeTime -= dt;

      // damage over time
      if (e.poisonTime > 0) {
        e.poisonTime -= dt;
        this.damage(e, (e.poisonDps + e.poisonPct * e.maxHp) * dt, 'true', 0, 0, null, false, true);
        if (!e.alive) continue;
      }
      if (e.burnTime > 0) {
        e.burnTime -= dt;
        this.damage(e, e.burnDps * dt, 'magic', 0, 0, null, false, true);
        if (!e.alive) continue;
      }
      if (e.def.regen && e.poisonTime <= 0 && e.burnTime <= 0) {
        e.hp = Math.min(e.maxHp, e.hp + e.def.regen * e.maxHp * dt);
      }

      if (e.def.id === 'dragon' && !e.enraged && e.hp < e.maxHp * 0.5) {
        e.enraged = true;
        this.events.emit('bossAbility', e, 'enrage');
      }
      if (e.def.ability && e.freezeTime <= 0) this.updateEnemyAbility(e, dt);

      if (e.move(dt)) this.leak(e);
    }
  }

  private updateEnemyAbility(e: Enemy, dt: number): void {
    e.abilityTimer -= dt;
    if (e.abilityTimer > 0) return;
    e.abilityTimer = e.def.abilityCooldown ?? 5;
    switch (e.def.ability) {
      case 'heal': {
        const targets = this.enemies.filter(
          (o) => o !== e && o.alive && o.hp < o.maxHp && Math.hypot(o.x - e.x, o.y - e.y) < 100,
        );
        for (const t of targets) t.hp = Math.min(t.maxHp, t.hp + t.maxHp * (t.boss ? 0.02 : 0.1));
        if (targets.length) this.events.emit('enemyCast', e, 'heal', targets);
        break;
      }
      case 'summon': {
        const hpMult = e.maxHp / e.def.hp;
        for (let i = 0; i < 3; i++) {
          this.spawnEnemy(
            { enemy: 'skeleton', route: 'ground', pathIndex: Math.max(0, e.pathIndex), waveIndex: e.waveIndex, hpMult: Math.max(1, hpMult * 0.8) },
            Math.max(0, e.distance - 24 - i * 20),
          );
        }
        this.events.emit('bossAbility', e, 'summon');
        break;
      }
      case 'stomp': {
        const hit = this.towers.filter((t) => Math.hypot(t.x - e.x, t.y - e.y) < 150);
        for (const t of hit) t.disabledTime = Math.max(t.disabledTime, 2.5);
        this.events.emit('bossAbility', e, 'stomp', hit);
        break;
      }
      case 'breath': {
        let nearest: Tower | null = null;
        let nd = 230;
        for (const t of this.towers) {
          const d = Math.hypot(t.x - e.x, t.y - e.y);
          if (d < nd) {
            nd = d;
            nearest = t;
          }
        }
        if (nearest) nearest.disabledTime = Math.max(nearest.disabledTime, 3.5);
        for (const s of this.soldiers) if (Math.hypot(s.x - e.x, s.y - e.y) < 110) s.hp -= 80;
        this.events.emit('bossAbility', e, 'breath', nearest);
        break;
      }
    }
  }

  private leak(e: Enemy): void {
    if (!e.alive) return;
    e.alive = false;
    this.releaseBlock(e);
    this.lives = Math.max(0, this.lives - e.def.livesCost);
    this.stats.leaks++;
    this.events.emit('enemyLeak', e, e.def.livesCost);
  }

  private releaseBlock(e: Enemy): void {
    if (e.blockedBy) {
      e.blockedBy.target = null;
      e.blockedBy = null;
    }
  }

  private updateSoldiers(dt: number): void {
    for (const s of this.soldiers) {
      if (!s.alive) continue;
      s.time -= dt;
      if (s.time <= 0 || s.hp <= 0) {
        s.alive = false;
        if (s.target) {
          s.target.blockedBy = null;
          s.target = null;
        }
        this.events.emit('soldierDeath', s, s.hp > 0);
        continue;
      }
      if (s.target && !s.target.alive) s.target = null;
      if (!s.target) {
        let best: Enemy | null = null;
        let bd = 34;
        for (const e of this.enemies) {
          if (!e.alive || e.flying || e.blockedBy) continue;
          const d = Math.hypot(e.x - s.x, e.y - s.y);
          if (d < bd) {
            bd = d;
            best = e;
          }
        }
        if (best) {
          s.target = best;
          best.blockedBy = s;
        }
      }
      if (s.target) {
        const t = s.target;
        s.attackAnim += dt;
        if (s.attackAnim >= 0.5) {
          s.attackAnim = 0;
          this.events.emit('soldierStrike', s, t);
        }
        this.damage(t, s.dps * dt, 'physical', 0.3, 0, null, false, true);
        if (t.freezeTime <= 0) s.hp -= t.def.attack * dt;
      }
    }
  }

  private updateTowers(dt: number): void {
    for (const t of this.towers) {
      if (t.cooldown > 0) t.cooldown -= dt;
      if (t.disabledTime > 0) {
        t.disabledTime -= dt;
        continue;
      }
      const s = t.stats;
      // Keep the current target if it is still valid for 'first' style stickiness only when equal; otherwise retarget.
      t.target = selectTarget(this.enemies, t.x, t.y, s.range, t.def.canHitAir, t.priority);
      if (!t.target) continue;
      t.angle = Math.atan2(t.target.y - t.y, t.target.x - t.x);
      if (t.cooldown <= 0) {
        this.fire(t, t.target);
        t.cooldown += 1 / s.rate;
        if (t.cooldown < 0) t.cooldown = 1 / s.rate;
      }
    }
  }

  private payloadFor(t: Tower): ProjectilePayload {
    const s = t.stats;
    return {
      damage: s.damage,
      type: t.def.damageType,
      splash: s.splash ?? 0,
      armorPen: s.armorPen ?? 0,
      magicPen: s.magicPen ?? 0,
      slow: s.slow ?? 0,
      slowDuration: s.slowDuration ?? 0,
      dot: s.dot ?? 0,
      dotPct: s.dotPct ?? 0,
      dotDuration: s.dotDuration ?? 0,
      freezeChance: s.freezeChance ?? 0,
      critChance: s.critChance ?? 0,
      critMult: s.critMult ?? 1,
      execute: s.execute ?? 0,
      chains: s.chains ?? 0,
      pierce: s.pierce ?? 0,
      cluster: s.cluster ?? 0,
      plague: !!s.plague,
      canHitAir: t.def.canHitAir,
    };
  }

  private fire(t: Tower, target: Enemy): void {
    const payload = this.payloadFor(t);
    this.events.emit('towerFire', t, target);
    if (t.def.projectile === 'instant') {
      const stun = t.stats.stunChance ?? 0;
      this.chainHit(t, target, payload, payload.chains, 'lightning', { x: t.x, y: t.y - 34 }, stun);
      return;
    }
    const p = this.projectilePool.acquire().reset(t.def.projectile, t.x, t.y - 26, target, t.def.projectileSpeed, t, payload);
    this.projectiles.push(p);
  }

  /** Hits `first` and then arcs to up to `chains` more enemies. */
  private chainHit(
    t: Tower | null,
    first: Enemy,
    payload: ProjectilePayload,
    chains: number,
    kind: 'lightning' | 'arcane',
    origin: { x: number; y: number },
    stunChance = 0,
  ): void {
    const points = [origin];
    const hit = new Set<number>();
    let cur: Enemy | null = first;
    let mult = 1;
    for (let i = 0; i <= chains && cur; i++) {
      points.push({ x: cur.x, y: cur.y });
      hit.add(cur.uid);
      const cx = cur.x;
      const cy = cur.y;
      this.hitEnemy(cur, payload, t, mult);
      if (cur.alive && stunChance > 0 && this.rng.chance(stunChance)) cur.applyFreeze(0.7);
      mult *= 0.82;
      let next: Enemy | null = null;
      let nd = 115;
      for (const e of this.enemies) {
        if (!canTarget(e, payload.canHitAir) || hit.has(e.uid)) continue;
        const d = Math.hypot(e.x - cx, e.y - cy);
        if (d < nd) {
          nd = d;
          next = e;
        }
      }
      cur = next;
    }
    this.events.emit('beam', points, kind);
  }

  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      if (!p.active) continue;
      if (p.step(dt)) this.onArrive(p);
    }
  }

  private onArrive(p: Projectile): void {
    const pl = p.payload;
    const t = p.tower && this.towers.includes(p.tower) ? p.tower : null;
    if (pl.splash > 0) {
      this.explode(p.x, p.y, pl.splash, pl, t, 1);
      this.events.emit('explosion', p.x, p.y, pl.splash, p.kind);
      if (pl.cluster > 0) {
        for (let i = 0; i < pl.cluster; i++) {
          const a = (i / pl.cluster) * Math.PI * 2 + this.rng.range(0, 1);
          const bx = p.x + Math.cos(a) * 48;
          const by = p.y + Math.sin(a) * 48;
          this.events.emit('cluster', p.x, p.y, bx, by);
          this.schedule(0.3, () => {
            this.explode(bx, by, 42, pl, t, 0.45);
            this.events.emit('explosion', bx, by, 42, 'cluster');
          });
        }
      }
      p.active = false;
      return;
    }

    const target = p.target;
    if (target && target.alive && !p.hit.has(target.uid)) {
      p.hit.add(target.uid);
      if (pl.chains > 0) {
        this.chainHit(t, target, pl, pl.chains, 'arcane', { x: target.x, y: target.y });
      } else {
        this.hitEnemy(target, pl, t, 1);
      }
      this.events.emit('projectileHit', p, target);
      // piercing arrows keep flying to the next enemy
      if (pl.pierce > 0 && p.hit.size <= pl.pierce) {
        let next: Enemy | null = null;
        let nd = 120;
        for (const e of this.enemies) {
          if (!canTarget(e, pl.canHitAir) || p.hit.has(e.uid)) continue;
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d < nd) {
            nd = d;
            next = e;
          }
        }
        if (next) {
          p.target = next;
          p.tx = next.x;
          p.ty = next.y;
          return;
        }
      }
    } else {
      this.events.emit('projectileMiss', p);
    }
    p.active = false;
  }

  private explode(x: number, y: number, radius: number, pl: ProjectilePayload, t: Tower | null, mult: number): void {
    for (const e of this.enemies) {
      if (!canTarget(e, pl.canHitAir)) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d <= radius + e.def.size * 0.5) this.hitEnemy(e, pl, t, mult * (d < radius * 0.5 ? 1 : 0.75));
    }
  }

  /** Applies a tower payload to an enemy: damage, crits, executes and status effects. */
  hitEnemy(e: Enemy, pl: ProjectilePayload, t: Tower | null, mult: number): void {
    if (!e.alive) return;
    let dmg = pl.damage * mult;
    let crit = false;
    if (pl.execute > 0 && !e.boss && e.hp / e.maxHp <= pl.execute) {
      this.damage(e, e.hp + 1, 'true', 0, 0, t, true, false);
      return;
    }
    if (pl.critChance > 0 && this.rng.chance(pl.critChance)) {
      dmg *= pl.critMult;
      crit = true;
    }
    this.damage(e, dmg, pl.type, pl.armorPen, pl.magicPen, t, crit, false);
    if (!e.alive) return;
    if (pl.slow > 0) e.applySlow(pl.slow, pl.slowDuration);
    if (pl.freezeChance > 0 && this.rng.chance(pl.freezeChance)) e.applyFreeze(1.2);
    if (pl.dot > 0) {
      if (pl.dotPct > 0 || pl.type === 'true') e.applyPoison(pl.dot, pl.dotPct, pl.dotDuration, pl.plague);
      else e.applyBurn(pl.dot, pl.dotDuration);
    }
  }

  /** Deals damage after resistances. Returns damage dealt. */
  damage(
    e: Enemy,
    amount: number,
    type: 'physical' | 'magic' | 'true',
    armorPen: number,
    magicPen: number,
    t: Tower | null,
    crit: boolean,
    silent: boolean,
  ): number {
    if (!e.alive || amount <= 0) return 0;
    // Direct hits always deal at least 1 damage; tiny damage-over-time ticks are not rounded up.
    const dealt = silent
      ? (computeDamage(amount * 1000, type, e.def.armor, e.def.magicResist, armorPen, magicPen) / 1000)
      : computeDamage(amount, type, e.def.armor, e.def.magicResist, armorPen, magicPen);
    e.hp -= dealt;
    if (t) t.damageDealt += dealt;
    if (!silent) {
      e.hitFlash = 0.12;
      this.events.emit('enemyHit', e, dealt, crit);
    }
    if (e.hp <= 0) this.kill(e, t);
    return dealt;
  }

  private kill(e: Enemy, t: Tower | null): void {
    if (!e.alive) return;
    e.alive = false;
    e.hp = 0;
    this.releaseBlock(e);
    // rewards grow gently with the enemy's wave HP scaling
    const reward = Math.round(e.def.reward * (1 + (e.maxHp / e.def.hp - 1) * 0.5));
    this.economy.add(reward);
    this.stats.kills++;
    if (t) t.kills++;
    if (e.boss) this.stats.bossesKilled++;
    if (e.poisonPlague && e.poisonTime > 0) {
      const near = this.enemies
        .filter((o) => o.alive && o !== e && !o.flying && Math.hypot(o.x - e.x, o.y - e.y) < 90)
        .sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))
        .slice(0, 2);
      for (const o of near) o.applyPoison(e.poisonDps, e.poisonPct, 4, true);
      if (near.length) this.events.emit('plague', e, near);
    }
    this.events.emit('enemyDeath', e, reward, t);
  }

  private cleanup(): void {
    if (this.enemies.some((e) => !e.alive)) {
      const keep: Enemy[] = [];
      for (const e of this.enemies) {
        if (e.alive) keep.push(e);
        else {
          this.waveAlive[e.waveIndex] = Math.max(0, (this.waveAlive[e.waveIndex] ?? 1) - 1);
          this.events.emit('enemyRemoved', e);
          this.enemyPool.release(e);
        }
      }
      this.enemies = keep;
    }
    if (this.projectiles.some((p) => !p.active)) {
      const keep: Projectile[] = [];
      for (const p of this.projectiles) {
        if (p.active) keep.push(p);
        else {
          this.events.emit('projectileRemoved', p);
          p.target = null;
          p.tower = null;
          this.projectilePool.release(p);
        }
      }
      this.projectiles = keep;
    }
    if (this.soldiers.some((s) => !s.alive)) this.soldiers = this.soldiers.filter((s) => s.alive);
  }

  private checkWaves(): void {
    for (let w = 0; w < this.waves.current; w++) {
      if (this.waveClearedFlags[w]) continue;
      if (!this.waves.spawnComplete(w)) continue;
      if ((this.waveAlive[w] ?? 0) > 0) continue;
      this.waveClearedFlags[w] = true;
      const reward = this.waves.waveDef(w).reward;
      this.economy.add(reward);
      this.stats.wavesCleared++;
      this.events.emit('waveCleared', w + 1, reward);
    }
  }

  private checkEnd(): void {
    if (this.lives <= 0) {
      this.state = 'defeat';
      this.events.emit('defeat', this.result());
      return;
    }
    if (this.waves.state === 'finished' && this.enemies.length === 0 && this.stats.wavesCleared >= this.waves.total) {
      this.state = 'victory';
      this.events.emit('victory', this.result());
    }
  }

  /** Is wave `n` (1-based) fully cleared? */
  isWaveCleared(n: number): boolean {
    return !!this.waveClearedFlags[n - 1];
  }

  result(): SessionResult {
    const victory = this.state === 'victory';
    const ratio = this.lives / this.maxLives;
    const stars = victory ? (ratio >= 0.9 ? 3 : ratio >= 0.5 ? 2 : 1) : 0;
    return {
      victory,
      mode: this.mode,
      mapId: this.map.id,
      challengeId: this.challenge?.id,
      wavesCompleted: this.stats.wavesCleared,
      totalWaves: this.waves.total,
      kills: this.stats.kills,
      goldEarned: this.economy.totalEarned,
      livesLeft: this.lives,
      maxLives: this.maxLives,
      stars,
      perfect: victory && this.lives === this.maxLives,
      bossesKilled: this.stats.bossesKilled,
    };
  }

  /** Debug/test helper: describe an enemy type. */
  static enemyInfo(id: EnemyId) {
    return ENEMIES[id];
  }
}
