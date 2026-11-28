// Full flow play-test: campaign victory incl. boss, result screen, unlock, persistence, defeat, menus, endless, challenge.
import { chromium } from 'playwright';
const URL = process.env.URL ?? 'http://127.0.0.1:5173/';
const OUT = process.env.OUT ?? '/tmp/shots';
const errors = [];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}\n${e.stack}`));
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
const wait = (ms) => page.waitForTimeout(ms);
const scenes = () => page.evaluate(() => window.__GAME__.scene.getScenes(true).map((s) => s.scene.key));
const click = async (x, y) => { await page.mouse.move(x, y); await wait(60); await page.mouse.down(); await wait(40); await page.mouse.up(); await wait(200); };
const check = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) errors.push('FAIL ' + msg); };

// In-page bot: builds/upgrades using the same public API the UI uses, and fast-forwards simulation time.
const BOT = () => {
  window.__bot = (seconds, useAbilities) => {
    const s = window.__KD__.session;
    const types = ['archer', 'cannon', 'mage', 'frost', 'archer', 'poison', 'mage', 'lightning', 'sniper', 'fire'];
    for (let t = 0; t < seconds && s.state === 'playing'; t += 0.05) {
      if (s.waves.canCallNext() && s.waves.countdown < 8) s.callNextWave();
      const type = types[s.towers.length % types.length];
      const wantBuild = s.towers.length < 24 && (s.towers.length < 6 || s.towers.every((x) => x.level >= 2));
      if (wantBuild && s.gold >= s.towerCost(type)) {
        let best = null, bc = -1;
        for (const c of s.grid.buildableCells()) {
          if (!s.grid.canPlace(c.cx, c.cy)) continue;
          const x = c.cx * 40 + 20, y = c.cy * 40 + 20; let cov = 0;
          for (const p of s.paths) for (let d = 0; d < p.length; d += 25) { const q = p.positionAt(d); if (Math.hypot(q.x - x, q.y - y) < 130) cov++; }
          if (cov > bc) { bc = cov; best = c; }
        }
        if (best) s.placeTower(type, best.cx, best.cy);
      } else {
        const u = s.towers.filter((x) => !x.maxed).sort((a, b) => (s.upgradeCost(a) ?? 1e9) - (s.upgradeCost(b) ?? 1e9))[0];
        if (u && s.gold >= s.upgradeCost(u)) s.upgradeTower(u);
      }
      if (useAbilities && s.enemies.length > 6) {
        const e = s.enemies.reduce((a, b) => (a.progress > b.progress ? a : b));
        if (s.abilities.ready('meteor') && s.gold >= 60) s.useAbility('meteor', e.x, e.y);
        if (s.abilities.ready('freeze') && s.gold >= 80 && e.progress > 0.6) s.useAbility('freeze');
        if (s.abilities.ready('reinforce') && s.gold >= 40) s.useAbility('reinforce', e.x, e.y);
        if (s.abilities.ready('heal') && s.gold >= 100 && s.lives < s.maxLives) s.useAbility('heal');
      }
      s.update(0.05);
    }
    return { wave: s.waveNumber, lives: s.lives, state: s.state, towers: s.towers.length, kills: s.stats.kills, bosses: s.stats.bossesKilled, abilities: [...s.stats.abilitiesUsed] };
  };
};

await page.goto(URL);
await page.waitForFunction(() => window.__GAME__?.scene?.isActive('Menu'), null, { timeout: 20000 });
await wait(800);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForFunction(() => window.__GAME__?.scene?.isActive('Menu'));
await wait(900);
await shot('20-menu-fresh');

// New Game -> straight into Green Valley
await click(640, 252);
await page.waitForFunction(() => window.__GAME__.scene.isActive('Game') && window.__KD__?.session, null, { timeout: 10000 });
check(true, 'New Game starts Green Valley');
await page.evaluate(BOT);
await wait(1200);

// Play the whole map in chunks, letting the renderer draw between chunks
let st;
let bossShot = false;
for (let i = 0; i < 200; i++) {
  st = await page.evaluate(() => window.__bot(6, true));
  await wait(30);
  const hasBoss = await page.evaluate(() => window.__KD__.session.enemies.some((e) => e.boss));
  if (hasBoss && !bossShot) { await wait(700); await shot('21-boss-intro'); await page.evaluate(() => window.__bot(14, true)); await wait(60); await shot('22-boss-fight'); bossShot = true; }
  if (i === 25) await shot('23-midgame-busy');
  if (st.state !== 'playing') break;
}
console.log('final', JSON.stringify(st));
check(st.state === 'victory', 'Green Valley won');
check(st.bosses >= 1, 'Boss defeated');
check(st.abilities.length >= 3, 'Abilities used in play: ' + st.abilities.join(','));
await page.waitForFunction(() => window.__GAME__.scene.isActive('Result'), null, { timeout: 10000 });
await wait(1800);
await shot('24-victory');
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kingdom-defenders.save')));
check(saved?.campaign?.['green-valley']?.completed === true, `save shows map completed with ${saved?.campaign?.['green-valley']?.stars} stars`);
check(saved?.profile?.xp > 0, `xp saved: ${saved?.profile?.xp}`);
check(Object.keys(saved?.achievements ?? {}).length >= 3, 'achievements saved: ' + Object.keys(saved?.achievements ?? {}).join(','));

// Next Level button -> Dark Forest
const btnX = await page.evaluate(() => { const sc = window.__GAME__.scene.getScene('Result'); const b = sc.children.list.find((o) => o.label?.text === 'Next Level'); return b ? { x: b.x, y: b.y } : null; });
check(!!btnX, 'Next Level button present');
await click(btnX.x, btnX.y);
await page.waitForFunction(() => window.__KD__?.session?.map?.id === 'dark-forest', null, { timeout: 10000 });
await wait(1500);
check(true, 'Next Level opened Dark Forest');
await shot('25-dark-forest');

// Force a defeat: let enemies through
await page.evaluate(() => { const s = window.__KD__.session; s.lives = 1; s.callNextWave(); });
for (let i = 0; i < 400; i++) { const r = await page.evaluate(() => { const s = window.__KD__.session; for (let k = 0; k < 4; k++) s.update(0.25); if (s.waves.canCallNext()) s.callNextWave(); return s.state; }); if (r !== 'playing') break; await wait(20); }
await page.waitForFunction(() => window.__GAME__.scene.isActive('Result'), null, { timeout: 15000 });
await wait(1500);
await shot('26-defeat');
const defeatBtns = await page.evaluate(() => window.__GAME__.scene.getScene('Result').children.list.filter((o) => o.label).map((o) => o.label.text));
check(defeatBtns.includes('Restart') && defeatBtns.includes('Return to Map'), 'Defeat screen buttons: ' + defeatBtns.join(', '));
// Return to map
const rt = await page.evaluate(() => { const b = window.__GAME__.scene.getScene('Result').children.list.find((o) => o.label?.text === 'Return to Map'); return { x: b.x, y: b.y }; });
await click(rt.x, rt.y);
await page.waitForFunction(() => window.__GAME__.scene.isActive('LevelSelect'), null, { timeout: 10000 });
await wait(800);
await shot('27-levelselect-unlocked');

// Reload page: progress persists
await page.reload();
await page.waitForFunction(() => window.__GAME__?.scene?.isActive('Menu'));
await wait(900);
const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('kingdom-defenders.save')).campaign['green-valley']?.completed);
check(persisted === true, 'Progress persists after reload');
await shot('28-menu-progress');

// Menus: Achievements, Credits, Settings, Endless, Challenges
await click(640, 252 + 5 * 56); await page.waitForFunction(() => window.__GAME__.scene.isActive('Achievements')); await wait(700); await shot('29-achievements');
await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__GAME__.scene.isActive('Menu')); await wait(600);
await click(640, 252 + 7 * 56); await page.waitForFunction(() => window.__GAME__.scene.isActive('Credits')); await wait(600); await shot('30-credits');
await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__GAME__.scene.isActive('Menu')); await wait(600);
await click(640, 252 + 6 * 56); await wait(500); check((await scenes()).includes('Settings'), 'Settings overlay opens'); await shot('31-settings');
await page.keyboard.press('Escape'); await wait(300);
check((await scenes()).join() === 'Menu', 'Settings closes back to menu');
await click(640, 252 + 3 * 56); await page.waitForFunction(() => window.__GAME__.scene.isActive('Modes')); await wait(700); await shot('32-endless');
await click(760, 120); await wait(900); await shot('33-challenges');
// start a challenge (Glass Castle = second card)
await click(1010, 200 + 96 + 42);
await page.waitForFunction(() => window.__KD__?.session?.challenge?.id === 'glass-castle', null, { timeout: 10000 });
await wait(1200);
const ch = await page.evaluate(() => ({ lives: window.__KD__.session.lives, gold: window.__KD__.session.gold, mode: window.__KD__.session.mode }));
check(ch.lives === 1 && ch.mode === 'challenge', 'Challenge rules applied: ' + JSON.stringify(ch));
await shot('34-challenge');

// Endless: start from Modes and fast forward a few waves
await page.evaluate(() => { const g = window.__GAME__; g.scene.stop('Game'); g.scene.start('Game', { mapId: 'green-valley', mode: 'endless' }); });
await page.waitForFunction(() => window.__KD__?.session?.mode === 'endless');
await page.evaluate(BOT);
for (let i = 0; i < 25; i++) { await page.evaluate(() => window.__bot(6, true)); await wait(30); }
const en = await page.evaluate(() => ({ wave: window.__KD__.session.waveNumber, total: window.__KD__.session.totalWaves }));
check(en.wave >= 5 && en.total === null || en.total === Infinity || en.wave >= 5, 'Endless progresses: wave ' + en.wave);
await shot('35-endless-game');

// Mobile-ish viewport: game should scale without breaking coordinates
await page.setViewportSize({ width: 844, height: 390 });
await wait(800);
await shot('36-mobile-landscape');
const scaleInfo = await page.evaluate(() => { const g = window.__GAME__; return { w: g.scale.displaySize.width, h: g.scale.displaySize.height, gw: g.scale.gameSize.width }; });
check(scaleInfo.gw === 1280 && scaleInfo.w <= 844, 'Responsive scaling keeps 1280 game coords: ' + JSON.stringify(scaleInfo));

console.log('\nERRORS:', errors.length);
for (const e of errors.slice(0, 15)) console.log(e);
await browser.close();
process.exit(errors.length ? 1 : 0);
