import { GameSession } from '../src/core/GameSession';
import { MAPS } from '../src/core/data/maps';
import { botStep } from './helpers';
for (const m of MAPS) {
  const s = new GameSession({ map: m, mode: 'campaign', firstDelay: 10 });
  for (let t = 0; t < 4000 && s.state === 'playing'; t += 1 / 20) {
    botStep(s, ['archer', 'cannon', 'mage', 'frost', 'archer', 'poison', 'mage', 'lightning', 'sniper', 'fire'], Number((globalThis as { process?: { env: Record<string, string> } }).process?.env.MAXT ?? 18));
    s.update(1 / 20);
  }
  console.log(m.name.padEnd(18), s.state.padEnd(8), 'wave', s.waveNumber, 'lives', s.lives, 'towers', s.towers.length, 'lvls', s.towers.reduce((a,t)=>a+t.level,0), 'time', s.time.toFixed(0), 'gold', s.gold);
}
