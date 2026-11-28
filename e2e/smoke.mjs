// Browser play-test: drives the real UI with mouse clicks and inspects game state.
import { chromium } from 'playwright';
const URL = process.env.URL ?? 'http://127.0.0.1:5173/';
const OUT = process.env.OUT ?? '/tmp/shots';
const errors = [];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}\n${e.stack}`));
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
const wait = (ms) => page.waitForTimeout(ms);
const active = () => page.evaluate(() => window.__GAME__.scene.getScenes(true).map((s) => s.scene.key));
const click = async (x, y) => { await page.mouse.move(x, y); await wait(60); await page.mouse.down(); await wait(40); await page.mouse.up(); await wait(150); };

await page.goto(URL);
await page.waitForFunction(() => window.__GAME__?.scene?.isActive('Menu'), null, { timeout: 20000 });
await wait(1200);
await shot('01-menu');
console.log('scenes', await active());

// Campaign -> level select
await click(640, 252 + 2 * 56);
await page.waitForFunction(() => window.__GAME__.scene.isActive('LevelSelect'), null, { timeout: 5000 }).catch(() => {});
await wait(500);
console.log('after campaign click', await active());
await shot('02-levelselect');
await click(230, 470); // node 1
await wait(500);
await shot('03-mapmodal');
await click(770, 530); // Defend!
await page.waitForFunction(() => window.__GAME__.scene.isActive('Game'), null, { timeout: 10000 });
await wait(1500);
await shot('04-game-start');

// find good build cells via exposed session
const cells = await page.evaluate(() => {
  const s = window.__KD__.session;
  const out = [];
  for (const c of s.grid.buildableCells()) {
    const x = c.cx * 40 + 20, y = c.cy * 40 + 20;
    let cov = 0;
    for (const p of s.paths) for (let d = 0; d < p.length; d += 20) { const q = p.positionAt(d); if (Math.hypot(q.x - x, q.y - y) < 130) cov++; }
    out.push({ x, y, cov });
  }
  return out.sort((a, b) => b.cov - a.cov).slice(0, 30);
});
// Place towers through the real shop UI: click shop slot, then the map cell
const shopX = (i) => 640 - (8 * 74) / 2 - 8 + 8 + i * 74 + 37;
let placed = 0;
for (const [slot, cell] of [[0, cells[0]], [1, cells[3]], [2, cells[6]], [3, cells[9]]]) {
  await click(shopX(slot), 679);
  await page.mouse.move(cell.x, cell.y); await wait(120);
  if (placed === 1) await shot('05-placement-preview');
  await click(cell.x, cell.y);
  placed++;
}
const towerCount = await page.evaluate(() => window.__KD__.session.towers.length);
console.log('towers placed via UI:', towerCount, 'gold', await page.evaluate(() => window.__KD__.session.gold));
// invalid placement on road
await click(shopX(0), 679);
await click(260, 300);
await wait(200);
await shot('06-invalid-toast');
console.log('after invalid click (should still be Game, not paused)', await active());
// give some gold so UI upgrade/spells can be exercised
await page.evaluate(() => window.__KD__.session.economy.add(600));
// start wave via button, speed up
await click(640, 30);
const waveStarted = await page.evaluate(() => window.__KD__.session.waveNumber);
console.log('wave after Start button:', waveStarted);
await click(1150, 30); await click(1150, 30); // 3x
await wait(4000);
await shot('07-wave1');
// select a tower and open panel
await click(cells[0].x, cells[0].y);
await wait(400);
await shot('08-tower-panel');
const before = await page.evaluate(() => window.__KD__.session.towers.map((t) => t.level).join(','));
await page.keyboard.press('u');
await wait(300);
const after = await page.evaluate(() => window.__KD__.session.towers.map((t) => t.level).join(','));
console.log('upgrade via U key levels', before, '->', after);
const prBefore = await page.evaluate(() => window.__KD__.session.towers.map((t) => t.priority).join(','));
await page.keyboard.press('t'); await wait(200);
const prAfter = await page.evaluate(() => window.__KD__.session.towers.map((t) => t.priority).join(','));
console.log('target priority via T', prBefore, '->', prAfter);
await shot('08b-tower-upgraded');
await page.keyboard.press('Escape');
await wait(200);
console.log('after Esc deselect', await active());

// play several waves with a simple in-page bot that uses the public session API (like a player would)
await page.evaluate(() => {
  const s = window.__KD__.session;
  window.__botTimer = setInterval(() => {
    if (s.waves.canCallNext() && s.waves.countdown < 12) s.callNextWave();
    const types = ['archer', 'cannon', 'mage', 'frost', 'poison', 'lightning', 'sniper', 'fire'];
    const t = types[s.towers.length % types.length];
    if (s.gold > s.towerCost(t) + 40 && s.towers.length < 16) {
      let best = null, bc = -1;
      for (const c of s.grid.buildableCells()) { if (!s.grid.canPlace(c.cx, c.cy)) continue; const x = c.cx * 40 + 20, y = c.cy * 40 + 20; let cov = 0; for (const p of s.paths) for (let d = 0; d < p.length; d += 25) { const q = p.positionAt(d); if (Math.hypot(q.x - x, q.y - y) < 130) cov++; } if (cov > bc) { bc = cov; best = c; } }
      if (best) s.placeTower(t, best.cx, best.cy);
    } else {
      const u = s.towers.filter((x) => !x.maxed).sort((a, b) => a.level - b.level)[0];
      if (u && s.gold >= s.upgradeCost(u)) s.upgradeTower(u);
    }
  }, 400);
});
await wait(9000);
await shot('09-midgame');
// abilities via UI: meteor (Q + click on road), freeze (E), reinforcements (R + click road)
const roadPt = await page.evaluate(() => { const s = window.__KD__.session; const e = s.enemies[0]; return e ? { x: e.x, y: e.y } : s.paths[0].positionAt(500); });
await page.evaluate(() => window.__KD__.session.economy.add(500));
await page.keyboard.press('q'); await click(roadPt.x, roadPt.y);
await wait(450);
await shot('10-meteor');
await page.keyboard.press('e');
await wait(300);
await shot('11-freeze');
const road2 = await page.evaluate(() => window.__KD__.session.paths[0].positionAt(700));
await page.keyboard.press('r'); await click(road2.x, road2.y);
await wait(600);
await shot('12-reinforce');
await page.evaluate(() => { window.__KD__.session.lives = Math.max(1, window.__KD__.session.lives - 5); });
await page.keyboard.press('w');
await wait(300);
const abil = await page.evaluate(() => ({ cds: window.__KD__.session.abilities.cooldowns, soldiers: window.__KD__.session.soldiers.length, used: [...window.__KD__.session.stats.abilitiesUsed] }));
console.log('abilities', JSON.stringify(abil));
await wait(15000);
await shot('13-later');
const st = await page.evaluate(() => { const s = window.__KD__.session; return { wave: s.waveNumber, lives: s.lives, gold: s.gold, kills: s.stats.kills, towers: s.towers.length, enemies: s.enemies.length, state: s.state }; });
console.log('state', JSON.stringify(st));

// Pause menu via button
await click(1234, 30);
await wait(400);
console.log('after pause', await active());
await shot('14-pause');
await click(640, 262); // resume
await wait(300);
console.log('after resume', await active());

console.log('ERRORS:', errors.length);
for (const e of errors.slice(0, 20)) console.log(e);
await browser.close();
