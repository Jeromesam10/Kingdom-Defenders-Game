import { describe, expect, it } from 'vitest';
import { GameSession } from '../src/core/GameSession';
import { ENEMIES } from '../src/core/data/enemies';
import { MAPS } from '../src/core/data/maps';
import { ABILITIES, CHALLENGES, HEAL_AMOUNT } from '../src/core/data/meta';
import { buildWave, countWaveEnemies, endlessConfig, generateCampaignWaves } from '../src/core/data/waves';
import { WaveManager } from '../src/core/systems';
import { botStep, cellsNearPath, makeSession, run } from './helpers';

describe('Waves', () => {
  it('every campaign map has 20 waves with a mid boss and a final boss', () => {
    for (const m of MAPS) {
      const waves = generateCampaignWaves(m);
      expect(waves).toHaveLength(20);
      expect(waves[19].boss).toBe(m.boss);
      expect(ENEMIES[waves[19].boss!].boss).toBe(true);
      expect(waves[9].boss).toBe(m.miniBoss);
      // difficulty ramps up
      const strength = (i: number) =>
        waves[i].groups.reduce((s, g) => s + g.count * ENEMIES[g.enemy].threat, 0) * waves[i].hpMult;
      expect(strength(15)).toBeGreaterThan(strength(2) * 3);
    }
  });

  it('there are at least three different bosses across the campaign', () => {
    const bosses = new Set(MAPS.map((m) => m.boss));
    expect(bosses.size).toBeGreaterThanOrEqual(3);
  });

  it('spawns every enemy in a wave exactly once', () => {
    const waves = generateCampaignWaves(MAPS[2]);
    const wm = new WaveManager((i) => waves[i], waves.length, 2, 1, 5);
    const spawned: string[] = [];
    let wavesStarted = 0;
    wm.onWaveStart = () => wavesStarted++;
    for (let t = 0; t < 120; t += 1 / 30) {
      wm.update(1 / 30, (req) => spawned.push(`${req.waveIndex}:${req.enemy}`));
      if (wm.current >= 2 && wm.state !== 'spawning') break;
    }
    const expected = countWaveEnemies(waves[0]) + countWaveEnemies(waves[1]);
    expect(spawned).toHaveLength(expected);
    expect(wavesStarted).toBe(2);
  });

  it('does not allow calling a wave while one is spawning (no overlap)', () => {
    const waves = generateCampaignWaves(MAPS[0]);
    const wm = new WaveManager((i) => waves[i], waves.length, 1, 10, 10);
    expect(wm.canCallNext()).toBe(true);
    const bonus = wm.callNext();
    expect(bonus).toBe(25); // 10s * 2.5
    expect(wm.state).toBe('spawning');
    expect(wm.canCallNext()).toBe(false);
    expect(wm.callNext()).toBe(0);
    expect(wm.current).toBe(1);
  });

  it('detects wave completion and pays the wave reward', () => {
    const s = makeSession();
    const cleared: number[] = [];
    s.events.on('waveCleared', (n: number) => cleared.push(n));
    s.callNextWave();
    // kill everything as it appears
    for (let t = 0; t < 60 && !cleared.length; t += 1 / 30) {
      s.update(1 / 30);
      for (const e of s.enemies) s.damage(e, 9999, 'true', 0, 0, null, false, false);
    }
    expect(cleared).toEqual([1]);
    expect(s.isWaveCleared(1)).toBe(true);
  });

  it('early call gives a gold bonus', () => {
    const s = makeSession();
    const g = s.gold;
    const bonus = s.callNextWave();
    expect(bonus).toBeGreaterThan(0);
    expect(s.gold).toBe(g + bonus);
    expect(s.callNextWave()).toBe(-1);
  });

  it('endless waves keep getting harder and include bosses', () => {
    const cfg = endlessConfig(MAPS[0]);
    expect(buildWave(10, cfg).boss).toBeTruthy();
    expect(buildWave(20, cfg).boss).toBeTruthy();
    expect(buildWave(40, cfg).hpMult).toBeGreaterThan(buildWave(10, cfg).hpMult);
    const s = makeSession(0, 'endless');
    expect(s.totalWaves).toBe(Infinity);
  });
});

describe('Abilities', () => {
  it('meteor damages enemies in the area after a delay, then goes on cooldown', () => {
    const s = makeSession();
    s.economy.add(500);
    const e = s.spawnEnemy({ enemy: 'troll', route: 'ground', pathIndex: 0, waveIndex: 0, hpMult: 1 }, 300);
    e.freezeTime = 5;
    const gold = s.gold;
    expect(s.useAbility('meteor', e.x, e.y).ok).toBe(true);
    expect(s.gold).toBe(gold - ABILITIES.meteor.cost);
    expect(e.hp).toBe(e.maxHp);
    run(s, 1);
    expect(e.hp).toBeLessThan(e.maxHp - 300);
    expect(s.useAbility('meteor', e.x, e.y)).toEqual({ ok: false, reason: 'cooldown' });
    run(s, ABILITIES.meteor.cooldown);
    expect(s.abilities.ready('meteor')).toBe(true);
  });

  it('healing restores lives up to the maximum only', () => {
    const s = makeSession();
    expect(s.useAbility('heal').reason).toBe('full');
    s.lives = s.maxLives - 8;
    expect(s.useAbility('heal').ok).toBe(true);
    expect(s.lives).toBe(s.maxLives - 8 + HEAL_AMOUNT);
    s.lives = s.maxLives - 2;
    s.abilities.cooldowns.heal = 0;
    s.economy.add(500);
    s.useAbility('heal');
    expect(s.lives).toBe(s.maxLives);
  });

  it('freeze stops all enemies; bosses are frozen for less time', () => {
    const s = makeSession();
    const a = s.spawnEnemy({ enemy: 'orc', route: 'ground', pathIndex: 0, waveIndex: 0, hpMult: 1 }, 100);
    const b = s.spawnEnemy({ enemy: 'trollWarlord', route: 'ground', pathIndex: 0, waveIndex: 0, hpMult: 1 }, 50);
    s.useAbility('freeze');
    const d = a.distance;
    run(s, 1);
    expect(a.distance).toBe(d);
    expect(b.freezeTime).toBeLessThan(a.freezeTime);
  });

  it('reinforcements must be placed near the road and block enemies', () => {
    const s = makeSession();
    expect(s.useAbility('reinforce', 1000, 650).reason).toBe('path');
    const p = s.paths[0].positionAt(400);
    expect(s.useAbility('reinforce', p.x, p.y).ok).toBe(true);
    expect(s.soldiers).toHaveLength(3);
    const e = s.spawnEnemy({ enemy: 'orc', route: 'ground', pathIndex: 0, waveIndex: 0, hpMult: 1 }, 330);
    e.lane = 0;
    run(s, 3);
    expect(e.blockedBy !== null || !e.alive || e.hp < e.maxHp).toBe(true);
    expect(e.distance).toBeLessThan(420);
  });

  it('abilities cost gold and are refused when broke', () => {
    const s = makeSession();
    while (s.gold > 0) s.economy.spend(1);
    expect(s.useAbility('freeze').reason).toBe('gold');
    expect(s.gold).toBe(0);
  });
});

describe('Victory & defeat', () => {
  it('loses when lives reach zero', () => {
    const s = makeSession();
    let defeated = false;
    s.events.on('defeat', () => (defeated = true));
    s.lives = 2;
    s.spawnEnemy({ enemy: 'wolf', route: 'ground', pathIndex: 0, waveIndex: 0, hpMult: 1 }, s.paths[0].length - 5);
    s.spawnEnemy({ enemy: 'wolf', route: 'ground', pathIndex: 0, waveIndex: 0, hpMult: 1 }, s.paths[0].length - 5);
    run(s, 1);
    expect(s.lives).toBe(0);
    expect(s.state).toBe('defeat');
    expect(defeated).toBe(true);
    expect(s.result().victory).toBe(false);
  });

  it('wins once every wave is cleared with lives remaining', () => {
    const challenge = { ...CHALLENGES[1], waveCount: 3 };
    const s = makeSession(0, 'challenge', challenge);
    let won = false;
    s.events.on('victory', () => (won = true));
    for (let t = 0; t < 600 && s.state === 'playing'; t += 1 / 30) {
      if (s.waves.canCallNext()) s.callNextWave();
      s.update(1 / 30);
      for (const e of s.enemies) s.damage(e, 99999, 'true', 0, 0, null, false, false);
    }
    expect(won).toBe(true);
    expect(s.state).toBe('victory');
    const r = s.result();
    expect(r.victory).toBe(true);
    expect(r.wavesCompleted).toBe(3);
    expect(r.stars).toBe(3);
    expect(r.perfect).toBe(true);
  });

  it('challenge rules restrict towers, count and selling', () => {
    const elem = makeSession(1, 'challenge', CHALLENGES.find((c) => c.id === 'elementalist'));
    const c = cellsNearPath(elem)[0];
    expect(elem.checkBuild('archer', c.cx, c.cy)).toBe('locked');
    expect(elem.checkBuild('mage', c.cx, c.cy)).toBeNull();

    const iron = makeSession(0, 'challenge', CHALLENGES.find((c) => c.id === 'iron-budget'));
    const ic = cellsNearPath(iron)[0];
    const t = iron.placeTower('archer', ic.cx, ic.cy);
    expect(t.ok).toBe(true);
    expect(iron.sellTower((t as unknown as { tower: never }).tower)).toBe(false);

    const six = makeSession(2, 'challenge', CHALLENGES.find((c) => c.id === 'six-towers'));
    six.economy.add(5000);
    for (let i = 0; i < 6; i++) {
      const c = cellsNearPath(six).find((cc) => six.grid.canPlace(cc.cx, cc.cy))!;
      expect(six.placeTower('archer', c.cx, c.cy).ok).toBe(true);
    }
    const free = cellsNearPath(six).find((cc) => six.grid.canPlace(cc.cx, cc.cy))!;
    expect(six.checkBuild('archer', free.cx, free.cy)).toBe('limit');
    expect(six.useAbility('freeze').reason).toBe('disabled');
  });

  it('a bot playing reasonably can beat Green Valley, and doing nothing loses', () => {
    const idle = makeSession(0);
    for (let t = 0; t < 1500 && idle.state === 'playing'; t += 1 / 20) {
      if (idle.waves.canCallNext()) idle.callNextWave();
      idle.update(1 / 20);
    }
    expect(idle.state).toBe('defeat');

    const s = new GameSession({ map: MAPS[0], mode: 'campaign', firstDelay: 10 });
    for (let t = 0; t < 2400 && s.state === 'playing'; t += 1 / 20) {
      botStep(s, ['archer', 'cannon', 'mage', 'frost', 'archer', 'poison', 'mage', 'lightning', 'sniper', 'fire']);
      s.update(1 / 20);
    }
    expect(s.state).toBe('victory');
    expect(s.stats.bossesKilled).toBeGreaterThanOrEqual(1);
  });
});
