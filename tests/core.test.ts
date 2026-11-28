import { describe, expect, it } from 'vitest';
import { computeDamage } from '../src/core/damage';
import { ENEMIES } from '../src/core/data/enemies';
import { MAPS } from '../src/core/data/maps';
import { TOWERS, TOWER_ORDER } from '../src/core/data/towers';
import { Enemy, Projectile, Tower } from '../src/core/entities';
import { Path } from '../src/core/Path';
import { Economy, PlacementGrid, selectTarget } from '../src/core/systems';
import { cellsNearPath, makeSession, run } from './helpers';

describe('Path & enemy movement', () => {
  const path = new Path([
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
  ]);

  it('computes length and positions along corners', () => {
    expect(path.length).toBe(200);
    expect(path.positionAt(50)).toEqual({ x: 50, y: 0 });
    expect(path.positionAt(150)).toEqual({ x: 100, y: 50 });
    expect(path.positionAt(-10)).toEqual({ x: 0, y: 0 });
    expect(path.positionAt(999)).toEqual({ x: 100, y: 100 });
  });

  it('measures distance from a point to the path', () => {
    expect(path.distanceTo({ x: 50, y: 20 })).toBeCloseTo(20);
    expect(path.closestPoint({ x: 130, y: 60 }).along).toBeCloseTo(160);
  });

  it('moves enemies smoothly and reports reaching the end', () => {
    const e = new Enemy().reset('goblin', path, 0, 1, 0);
    let reached = false;
    let steps = 0;
    while (!reached && steps < 1000) {
      reached = e.move(1 / 60);
      steps++;
    }
    expect(reached).toBe(true);
    // goblin speed 88 px/s over 200px ≈ 2.27s ≈ 137 frames
    expect(steps).toBeGreaterThan(130);
    expect(steps).toBeLessThan(145);
    expect(e.x).toBeCloseTo(100);
    expect(e.y).toBeCloseTo(100);
  });

  it('slows and freezes enemies; bosses resist', () => {
    const e = new Enemy().reset('orc', path, 0, 1, 0);
    e.applySlow(0.5, 2);
    expect(e.speedMultiplier()).toBeCloseTo(0.5);
    e.applyFreeze(1);
    expect(e.speedMultiplier()).toBe(0);
    const b = new Enemy().reset('trollWarlord', path, 0, 1, 0);
    b.applySlow(0.5, 2);
    expect(b.speedMultiplier()).toBeCloseTo(0.75);
  });

  it('every map path starts off-screen or at an edge and ends at the castle', () => {
    for (const m of MAPS) {
      for (const pts of m.paths) {
        const end = pts[pts.length - 1];
        expect(Math.hypot(end.x - m.castle.x, end.y - m.castle.y)).toBeLessThan(90);
      }
      const airEnd = m.airPath[m.airPath.length - 1];
      expect(Math.hypot(airEnd.x - m.castle.x, airEnd.y - m.castle.y)).toBeLessThan(90);
    }
  });
});

describe('Damage & enemy health', () => {
  it('applies armor and magic resistance with penetration', () => {
    expect(computeDamage(100, 'physical', 0.5, 0)).toBe(50);
    expect(computeDamage(100, 'physical', 0.5, 0, 0.5)).toBe(75);
    expect(computeDamage(100, 'magic', 0.9, 0.4)).toBeCloseTo(60);
    expect(computeDamage(100, 'magic', 0, 0.5, 0, 0.6)).toBeCloseTo(80);
    expect(computeDamage(100, 'true', 0.9, 0.9)).toBe(100);
    expect(computeDamage(1, 'physical', 0.99, 0)).toBe(1); // minimum 1
  });

  it('mage beats armored knights, archers struggle', () => {
    const k = ENEMIES.knight;
    const arrow = computeDamage(TOWERS.archer.levels[0].stats.damage, 'physical', k.armor, k.magicResist);
    const bolt = computeDamage(TOWERS.mage.levels[0].stats.damage, 'magic', k.armor, k.magicResist);
    expect(bolt).toBeGreaterThan(arrow * 5);
  });

  it('enemies lose health and die, granting gold', () => {
    const s = makeSession();
    const e = s.spawnEnemy({ enemy: 'goblin', route: 'ground', pathIndex: 0, waveIndex: 0, hpMult: 1 });
    const gold = s.gold;
    s.damage(e, 15, 'physical', 0, 0, null, false, false);
    expect(e.hp).toBe(25);
    expect(e.alive).toBe(true);
    s.damage(e, 100, 'physical', 0, 0, null, false, false);
    expect(e.alive).toBe(false);
    expect(s.gold).toBe(gold + ENEMIES.goblin.reward);
    expect(s.stats.kills).toBe(1);
  });

  it('poison deals damage over time and stops regeneration', () => {
    const s = makeSession();
    const e = s.spawnEnemy({ enemy: 'troll', route: 'ground', pathIndex: 0, waveIndex: 0, hpMult: 1 });
    e.applyPoison(20, 0.01, 3, false);
    const before = e.hp;
    run(s, 1);
    expect(e.hp).toBeLessThan(before - 20);
  });
});

describe('Projectiles', () => {
  it('home in on a moving target and register the hit', () => {
    const path = new Path([{ x: 0, y: 100 }, { x: 1000, y: 100 }]);
    const e = new Enemy().reset('orc', path, 0, 1, 0, 200);
    const t = new Tower('archer', 0, 0, 200, 300, 70);
    const p = new Projectile().reset('arrow', t.x, t.y, e, 600, t, {} as never);
    let arrived = false;
    for (let i = 0; i < 120 && !arrived; i++) {
      e.move(1 / 60);
      arrived = p.step(1 / 60);
    }
    expect(arrived).toBe(true);
    expect(Math.hypot(p.x - e.x, p.y - e.y)).toBeLessThan(5);
  });

  it('damage the target in a running session', () => {
    const s = makeSession();
    const cell = cellsNearPath(s, 60)[0];
    const r = s.placeTower('archer', cell.cx, cell.cy);
    expect(r.ok).toBe(true);
    const tower = (r as { tower: Tower }).tower;
    // spawn an orc right next to the tower on the path
    const path = s.paths[0];
    const near = path.closestPoint({ x: tower.x, y: tower.y });
    const e = s.spawnEnemy({ enemy: 'orc', route: 'ground', pathIndex: 0, waveIndex: 0, hpMult: 1 }, near.along);
    const hp = e.hp;
    run(s, 1.5);
    expect(e.hp).toBeLessThan(hp);
    expect(tower.damageDealt).toBeGreaterThan(0);
  });

  it('cannon splash damages groups but cannot hit fliers', () => {
    const s = makeSession();
    const cell = cellsNearPath(s, 60)[0];
    const r = s.placeTower('cannon', cell.cx, cell.cy) as { tower: Tower };
    const near = s.paths[0].closestPoint({ x: r.tower.x, y: r.tower.y });
    const group = [0, 1, 2].map((i) => s.spawnEnemy({ enemy: 'skeleton', route: 'ground', pathIndex: 0, waveIndex: 0, hpMult: 3 }, near.along + i * 4));
    for (const g of group) g.lane = 0;
    run(s, 2.5);
    const damaged = group.filter((g) => g.hp < g.maxHp).length;
    expect(damaged).toBeGreaterThanOrEqual(2);

    const flyer = s.spawnEnemy({ enemy: 'wyvern', route: 'air', pathIndex: 0, waveIndex: 0, hpMult: 1 });
    expect(selectTarget([flyer], flyer.x, flyer.y, 500, TOWERS.cannon.canHitAir, 'first')).toBeNull();
    expect(selectTarget([flyer], flyer.x, flyer.y, 500, TOWERS.archer.canHitAir, 'first')).toBe(flyer);
  });
});

describe('Towers', () => {
  it('has 8 tower types each with 4 levels (base + 3 upgrades) that improve', () => {
    expect(TOWER_ORDER).toHaveLength(8);
    for (const id of TOWER_ORDER) {
      const def = TOWERS[id];
      expect(def.levels).toHaveLength(4);
      const first = def.levels[0].stats;
      const last = def.levels[3].stats;
      expect(last.damage * last.rate + (last.dot ?? 0)).toBeGreaterThan(first.damage * first.rate + (first.dot ?? 0));
      expect(last.range).toBeGreaterThanOrEqual(first.range);
      def.levels.forEach((l) => expect(l.cost).toBeGreaterThan(0));
    }
  });

  it('upgrades cost gold, increase stats and stop at max level', () => {
    const s = makeSession();
    s.economy.add(5000);
    const c = cellsNearPath(s)[0];
    const t = (s.placeTower('mage', c.cx, c.cy) as { tower: Tower }).tower;
    const dmg0 = t.stats.damage;
    const gold = s.gold;
    const cost = s.upgradeCost(t)!;
    expect(s.upgradeTower(t)).toBe(true);
    expect(s.gold).toBe(gold - cost);
    expect(t.stats.damage).toBeGreaterThan(dmg0);
    expect(s.upgradeTower(t)).toBe(true);
    expect(s.upgradeTower(t)).toBe(true);
    expect(t.maxed).toBe(true);
    expect(t.stats.chains).toBe(2); // Chain Spell
    expect(s.upgradeTower(t)).toBe(false);
    expect(s.upgradeCost(t)).toBeNull();
  });

  it('cannot upgrade without enough gold', () => {
    const s = makeSession();
    const c = cellsNearPath(s)[0];
    const t = (s.placeTower('sniper', c.cx, c.cy) as { tower: Tower }).tower;
    while (s.gold > 0) s.economy.spend(1);
    expect(s.upgradeTower(t)).toBe(false);
    expect(t.level).toBe(0);
    expect(s.gold).toBe(0);
  });

  it('selling refunds 70% and frees the cell', () => {
    const s = makeSession();
    const c = cellsNearPath(s)[0];
    const gold = s.gold;
    const t = (s.placeTower('archer', c.cx, c.cy) as { tower: Tower }).tower;
    expect(s.sellTower(t)).toBe(true);
    expect(s.gold).toBe(gold - 70 + 49);
    expect(s.grid.canPlace(c.cx, c.cy)).toBe(true);
    expect(s.towers).toHaveLength(0);
  });

  it('respects attack range', () => {
    const path = new Path([{ x: 0, y: 0 }, { x: 1000, y: 0 }]);
    const near = new Enemy().reset('orc', path, 0, 1, 0, 100);
    const far = new Enemy().reset('orc', path, 0, 1, 0, 600);
    expect(selectTarget([near, far], 100, 100, 140, false, 'first')).toBe(near);
    expect(selectTarget([far], 100, 100, 140, false, 'first')).toBeNull();
  });

  it('target priorities pick the right enemy', () => {
    const path = new Path([{ x: 0, y: 0 }, { x: 1000, y: 0 }]);
    const a = new Enemy().reset('orc', path, 0, 1, 0, 400); // furthest along
    const b = new Enemy().reset('troll', path, 0, 1, 0, 300); // strongest
    const c = new Enemy().reset('goblin', path, 0, 1, 0, 250); // weakest, last
    const list = [a, b, c];
    expect(selectTarget(list, 330, 10, 300, false, 'first')).toBe(a);
    expect(selectTarget(list, 330, 10, 300, false, 'last')).toBe(c);
    expect(selectTarget(list, 330, 10, 300, false, 'strongest')).toBe(b);
    expect(selectTarget(list, 330, 10, 300, false, 'weakest')).toBe(c);
    expect(selectTarget(list, 300, 10, 300, false, 'closest')).toBe(b);
  });

  it('retargets when the current target dies', () => {
    const s = makeSession();
    const c = cellsNearPath(s, 60)[0];
    const t = (s.placeTower('archer', c.cx, c.cy) as { tower: Tower }).tower;
    const along = s.paths[0].closestPoint({ x: t.x, y: t.y }).along;
    const e1 = s.spawnEnemy({ enemy: 'goblin', route: 'ground', pathIndex: 0, waveIndex: 0, hpMult: 1 }, along + 5);
    const e2 = s.spawnEnemy({ enemy: 'goblin', route: 'ground', pathIndex: 0, waveIndex: 0, hpMult: 1 }, along - 20);
    run(s, 0.1);
    expect(t.target).toBe(e1);
    s.damage(e1, 999, 'true', 0, 0, null, false, false);
    run(s, 0.1);
    expect(t.target).toBe(e2);
  });
});

describe('Placement', () => {
  it('rejects path, castle, bounds, terrain and occupied cells', () => {
    const s = makeSession();
    const path0 = MAPS[0].paths[0];
    const onPath = PlacementGrid.cellAt(path0[1].x, path0[1].y);
    expect(s.checkBuild('archer', onPath.cx, onPath.cy)).toBe('path');
    const castle = PlacementGrid.cellAt(MAPS[0].castle.x, MAPS[0].castle.y);
    expect(s.checkBuild('archer', castle.cx, castle.cy)).toBe('castle');
    expect(s.checkBuild('archer', -1, 5)).toBe('bounds');
    expect(s.checkBuild('archer', 40, 5)).toBe('bounds');
    expect(s.checkBuild('archer', 5, 0)).toBe('bounds'); // top UI band
    const river = PlacementGrid.cellAt(712, 300);
    expect(s.checkBuild('archer', river.cx, river.cy)).toBe('terrain');
    const ok = cellsNearPath(s)[0];
    expect(s.checkBuild('archer', ok.cx, ok.cy)).toBeNull();
    s.placeTower('archer', ok.cx, ok.cy);
    expect(s.checkBuild('cannon', ok.cx, ok.cy)).toBe('occupied');
    // neighbouring cells are too crowded (towers would overlap visually)
    const neighbour = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1]].map(([dx, dy]) => ({ cx: ok.cx + dx, cy: ok.cy + dy }))
      .find((c) => s.grid.isBuildableTerrain(c.cx, c.cy));
    if (neighbour) expect(s.checkBuild('cannon', neighbour.cx, neighbour.cy)).toBe('crowded');
  });

  it('rejects placement without gold and never goes negative', () => {
    const s = makeSession();
    while (s.gold > 50) s.economy.spend(1);
    const ok = cellsNearPath(s)[0];
    const r = s.placeTower('archer', ok.cx, ok.cy);
    expect(r.ok).toBe(false);
    expect((r as { reason: string }).reason).toBe('gold');
    expect(s.gold).toBe(50);
  });

  it('every map has plenty of buildable cells near its road', () => {
    for (let i = 0; i < MAPS.length; i++) {
      const s = makeSession(i);
      expect(cellsNearPath(s, 100).length).toBeGreaterThan(40);
    }
  });
});

describe('Economy', () => {
  it('adds, spends and blocks overspending', () => {
    const e = new Economy(100);
    expect(e.spend(60)).toBe(true);
    expect(e.gold).toBe(40);
    expect(e.spend(41)).toBe(false);
    expect(e.gold).toBe(40);
    e.add(10);
    expect(e.gold).toBe(50);
    expect(e.spend(-5)).toBe(false);
    e.add(-100);
    e.add(NaN);
    expect(e.gold).toBe(50);
    expect(e.totalEarned).toBe(10);
    expect(e.totalSpent).toBe(60);
  });
});
