import { chromium } from 'playwright';
const OUT = process.env.OUT ?? '/tmp/shots';
const errors = [];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => errors.push(e.message + '\n' + e.stack));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text()); });
const wait = (ms) => page.waitForTimeout(ms);
await page.goto(process.env.URL ?? 'http://127.0.0.1:5173/');
await page.waitForFunction(() => window.__GAME__?.scene?.isActive('Menu'));
for (const [mapId, name] of [['dragon-kingdom', 'dk'], ['frozen-mountains', 'fm'], ['volcanic-lands', 'vl']]) {
  await page.evaluate((id) => { const g = window.__GAME__; g.scene.getScenes(true)[0].scene.start('Game', { mapId: id, mode: 'campaign' }); }, mapId);
  await page.waitForFunction((id) => window.__KD__?.session?.map?.id === id && window.__GAME__.scene.isActive('Game'), mapId);
  await wait(3200);
  await page.evaluate(() => {
    const s = window.__KD__.session;
    s.economy.add(20000);
    const types = ['archer', 'cannon', 'mage', 'frost', 'poison', 'lightning', 'sniper', 'fire'];
    let i = 0;
    const cells = s.grid.buildableCells().map((c) => ({ ...c, d: Math.min(...s.paths.map((p) => p.distanceTo({ x: c.cx * 40 + 20, y: c.cy * 40 + 20 }))) })).filter((c) => c.d < 80).sort((a, b) => a.d - b.d);
    for (const c of cells) {
      if (i >= 16) break;
      if (!s.grid.canPlace(c.cx, c.cy)) continue;
      const r = s.placeTower(types[i % 8], c.cx, c.cy);
      if (r.ok) { for (let k = 0; k < (i % 4); k++) s.upgradeTower(r.tower); i++; }
    }
  });
  await wait(600);
  await page.screenshot({ path: `${OUT}/40-${name}-towers.png` });
}
// bosses on Dragon Kingdom
await page.evaluate(() => { const g = window.__GAME__; g.scene.getScenes(true)[0].scene.start('Game', { mapId: 'dragon-kingdom', mode: 'campaign' }); });
await page.waitForFunction(() => window.__KD__?.session?.map?.id === 'dragon-kingdom');
await wait(3000);
await page.evaluate(() => {
  const s = window.__KD__.session;
  s.economy.add(20000);
  const types = ['archer', 'mage', 'frost', 'lightning', 'sniper', 'poison', 'cannon', 'fire'];
  let i = 0;
  for (const c of s.grid.buildableCells()) { if (i >= 14) break; const d = Math.min(...s.paths.map((p) => p.distanceTo({ x: c.cx * 40 + 20, y: c.cy * 40 + 20 }))); if (d > 75 || !s.grid.canPlace(c.cx, c.cy)) continue; const r = s.placeTower(types[i % 8], c.cx, c.cy); if (r.ok) { s.upgradeTower(r.tower); s.upgradeTower(r.tower); i++; } }
  s.spawnEnemy({ enemy: 'dragon', route: 'ground', pathIndex: 0, waveIndex: 0, hpMult: 1 }, 900);
  s.spawnEnemy({ enemy: 'lichKing', route: 'ground', pathIndex: 1, waveIndex: 0, hpMult: 1 }, 500);
  s.spawnEnemy({ enemy: 'trollWarlord', route: 'ground', pathIndex: 0, waveIndex: 0, hpMult: 1 }, 400);
  for (let k = 0; k < 6; k++) s.spawnEnemy({ enemy: ['demon', 'knight', 'darkMage', 'troll', 'wolf', 'orc'][k], route: 'ground', pathIndex: k % 2, waveIndex: 0, hpMult: 1 }, 200 + k * 40);
  for (let k = 0; k < 3; k++) s.spawnEnemy({ enemy: 'wyvern', route: 'air', pathIndex: 0, waveIndex: 0, hpMult: 1 }, 200 + k * 50);
  s.enemies.forEach((e) => (e.abilityTimer = 0.5));
});
await wait(3500);
await page.screenshot({ path: `${OUT}/41-bosses.png` });
await page.evaluate(() => { const d = window.__KD__.session.enemies.find((e) => e.id === 'dragon'); if (d) d.hp = d.maxHp * 0.45; });
await wait(2500);
await page.screenshot({ path: `${OUT}/42-bosses-later.png` });
const st = await page.evaluate(() => window.__KD__.session.enemies.map((e) => `${e.id}:${Math.round(e.hp)}${e.enraged ? '(enraged)' : ''}`).join(' '));
console.log('enemies', st);
const disabled = await page.evaluate(() => window.__KD__.session.towers.filter((t) => t.disabledTime > 0).length);
console.log('towers disabled by boss abilities right now:', disabled);
console.log('ERRORS', errors.length, errors.slice(0, 5).join('\n'));
await browser.close();
