import Phaser from 'phaser';
import { ENEMY_ORDER, ENEMIES, type EnemyId } from '../core/data/enemies';
import type { MapTheme } from '../core/data/maps';
import { TOWER_ORDER, type TowerId } from '../core/data/towers';
import type { DecorKind } from '../core/mapgen';
import { artRng, circle, ellipse, glow, hGrad, line, poly, rGrad, rgba, roundRect, shade, vGrad, type Ctx } from './draw';

export function canvasTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: Ctx) => void): void {
  if (scene.textures.exists(key)) return;
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  const g = c.getContext('2d')!;
  draw(g);
  scene.textures.addCanvas(key, c);
}

// ======================================================================= TOWERS
export const TOWER_TEX_W = 72;
export const TOWER_TEX_H = 100;
export const TOWER_ANCHOR_Y = 92;
/** Pixel offset above the tower anchor where the weapon sits. */
export const towerWeaponOffset = (level: number): number => 44 + level * 6;

interface TowerPalette {
  body: number;
  dark: number;
  accent: number;
  trim: number;
  style: 'wood' | 'stone' | 'slender' | 'crystal' | 'moss' | 'metal' | 'scaffold' | 'basalt';
  widthB: number;
  widthT: number;
}

const PAL: Record<TowerId, TowerPalette> = {
  archer: { body: 0x9a6a3a, dark: 0x5d3b1c, accent: 0x4caf50, trim: 0xd9b25b, style: 'wood', widthB: 40, widthT: 34 },
  cannon: { body: 0x8d939c, dark: 0x4d525a, accent: 0xb33a3a, trim: 0x2c2f34, style: 'stone', widthB: 50, widthT: 44 },
  mage: { body: 0x7a68a8, dark: 0x3e2f66, accent: 0xc084fc, trim: 0xf2c94c, style: 'slender', widthB: 36, widthT: 26 },
  frost: { body: 0xa9d6ec, dark: 0x4f86a8, accent: 0xe0f7ff, trim: 0x7fd8ff, style: 'crystal', widthB: 40, widthT: 32 },
  poison: { body: 0x6f7f5c, dark: 0x3b4a2c, accent: 0x9bf04a, trim: 0x5b3d1f, style: 'moss', widthB: 42, widthT: 36 },
  lightning: { body: 0xb87333, dark: 0x6b3f17, accent: 0xffe066, trim: 0x4fd1ff, style: 'metal', widthB: 38, widthT: 30 },
  sniper: { body: 0x8a5a33, dark: 0x4a2e15, accent: 0xc2410c, trim: 0xe7c27d, style: 'scaffold', widthB: 46, widthT: 30 },
  fire: { body: 0x4a3a3a, dark: 0x241a1a, accent: 0xff6b2c, trim: 0xffb02e, style: 'basalt', widthB: 44, widthT: 36 },
};

function drawTowerBody(g: Ctx, id: TowerId, level: number): void {
  const p = PAL[id];
  const cx = TOWER_TEX_W / 2;
  const base = TOWER_ANCHOR_Y;
  const rnd = artRng(level * 31 + id.length * 7);

  // ground shadow & stone foundation
  ellipse(g, cx, base, 31, 9, 'rgba(0,0,0,0.35)');
  const fTop = base - 14;
  poly(g, [cx - 30, base - 3, cx - 28, fTop, cx + 28, fTop, cx + 30, base - 3, cx + 22, base + 2, cx - 22, base + 2],
    vGrad(g, fTop, base, [[0, '#a9a49b'], [1, '#5f5a53']]), '#3a3631', 1.5);
  for (let i = 0; i < 6; i++) line(g, cx - 26 + i * 10.5, fTop + 2, cx - 27 + i * 10.5, base - 2, 'rgba(40,36,30,0.35)', 1);
  line(g, cx - 28, fTop + 6, cx + 28, fTop + 6, 'rgba(40,36,30,0.35)', 1);

  const h = 26 + level * 6;
  const top = fTop - h;
  const wb = p.widthB / 2;
  const wt = p.widthT / 2;
  const bodyGrad = hGrad(g, cx - wb, cx + wb, [[0, rgba(shade(p.body, -0.25))], [0.35, rgba(shade(p.body, 0.15))], [1, rgba(shade(p.body, -0.4))]]);

  if (p.style === 'scaffold') {
    // lattice watchtower legs
    const legs = [[cx - wb, fTop, cx - wt, top], [cx + wb, fTop, cx + wt, top]];
    for (const [x1, y1, x2, y2] of legs) line(g, x1, y1, x2, y2, rgba(p.dark), 5);
    const steps = 3 + level;
    for (let i = 0; i < steps; i++) {
      const y1 = fTop - (h / steps) * i;
      const y2 = fTop - (h / steps) * (i + 1);
      const w1 = wb - (wb - wt) * (i / steps);
      const w2 = wb - (wb - wt) * ((i + 1) / steps);
      line(g, cx - w1, y1, cx + w2, y2, rgba(p.body), 2.5);
      line(g, cx + w1, y1, cx - w2, y2, rgba(p.body), 2.5);
      line(g, cx - w2, y2, cx + w2, y2, rgba(shade(p.body, 0.2)), 2.5);
    }
    // platform
    roundRect(g, cx - wt - 8, top - 6, (wt + 8) * 2, 8, 2, vGrad(g, top - 6, top + 2, [[0, rgba(shade(p.body, 0.3))], [1, rgba(p.dark)]]), rgba(p.dark), 1);
    // roof canopy
    poly(g, [cx - wt - 10, top - 8, cx, top - 22 - level * 2, cx + wt + 10, top - 8], vGrad(g, top - 26, top - 8, [[0, rgba(shade(p.accent, 0.2))], [1, rgba(shade(p.accent, -0.3))]]), rgba(shade(p.accent, -0.5)), 1.2);
  } else {
    poly(g, [cx - wb, fTop + 1, cx - wt, top, cx + wt, top, cx + wb, fTop + 1], bodyGrad, rgba(p.dark), 1.5);
    // texture per style
    g.save();
    g.beginPath();
    g.moveTo(cx - wb, fTop + 1);
    g.lineTo(cx - wt, top);
    g.lineTo(cx + wt, top);
    g.lineTo(cx + wb, fTop + 1);
    g.closePath();
    g.clip();
    if (p.style === 'wood') {
      for (let x = cx - wb; x < cx + wb; x += 6) line(g, x, top, x + 1, fTop, rgba(p.dark, 0.45), 1);
      line(g, cx - wb, fTop - 4, cx + wt, top + 6, rgba(p.dark, 0.7), 2.5);
      line(g, cx + wb, fTop - 4, cx - wt, top + 6, rgba(p.dark, 0.7), 2.5);
    } else if (p.style === 'crystal') {
      for (let i = 0; i < 6; i++) {
        const y = top + 6 + rnd() * h * 0.8;
        const x = cx - wb + rnd() * wb * 2;
        poly(g, [x, y - 7, x + 3, y, x, y + 5, x - 3, y], 'rgba(230,250,255,0.75)');
      }
      for (let y = top + 8; y < fTop; y += 9) line(g, cx - wb, y, cx + wb, y, 'rgba(255,255,255,0.25)', 1);
    } else if (p.style === 'metal') {
      for (let y = top + 6; y < fTop; y += 8) {
        line(g, cx - wb, y, cx + wb, y, rgba(p.dark, 0.6), 1.5);
        for (let x = cx - wb + 4; x < cx + wb; x += 8) circle(g, x, y + 3, 1.1, rgba(shade(p.body, 0.5)));
      }
    } else {
      // stone bricks
      let row = 0;
      for (let y = fTop - 7; y > top; y -= 7) {
        line(g, cx - wb, y, cx + wb, y, rgba(p.dark, 0.45), 1);
        const off = row % 2 ? 5 : 0;
        for (let x = cx - wb + off; x < cx + wb; x += 10) line(g, x, y, x, y + 7, rgba(p.dark, 0.35), 1);
        row++;
      }
      if (p.style === 'moss') {
        for (let i = 0; i < 10; i++) circle(g, cx - wb + rnd() * wb * 2, top + rnd() * h, 2 + rnd() * 3, 'rgba(110,170,60,0.55)');
      }
      if (p.style === 'basalt') {
        g.strokeStyle = rgba(p.accent, 0.9);
        g.lineWidth = 1.6;
        g.shadowColor = rgba(p.trim);
        g.shadowBlur = 6;
        for (let i = 0; i < 3 + level; i++) {
          let x = cx - wb * 0.7 + rnd() * wb * 1.4;
          let y = fTop - 2;
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 0; k < 4; k++) {
            x += (rnd() - 0.5) * 8;
            y -= h / 5;
            g.lineTo(x, y);
          }
          g.stroke();
        }
        g.shadowBlur = 0;
      }
    }
    g.restore();

    // windows
    const winCol = id === 'mage' ? 0xd8b4fe : id === 'frost' ? 0xe0f7ff : id === 'fire' ? 0xffa046 : id === 'lightning' ? 0x9be7ff : 0xffd27a;
    const wy = top + h * 0.45;
    glow(g, cx, wy, 9, winCol, 0.5);
    roundRect(g, cx - 3.5, wy - 6, 7, 11, 3.5, rgba(winCol), rgba(p.dark), 1);
    if (level >= 2) {
      roundRect(g, cx - 3, fTop - 12, 6, 10, 3, rgba(shade(p.dark, -0.3)));
    }

    // crown / parapet
    if (p.style === 'stone' || p.style === 'moss' || p.style === 'basalt' || p.style === 'crystal') {
      const cw = wt + 5;
      roundRect(g, cx - cw, top - 5, cw * 2, 7, 1.5, vGrad(g, top - 5, top + 2, [[0, rgba(shade(p.body, 0.3))], [1, rgba(shade(p.body, -0.3))]]), rgba(p.dark), 1);
      for (let x = cx - cw; x < cx + cw - 2; x += 8) roundRect(g, x, top - 10, 5, 6, 1, rgba(shade(p.body, 0.1)), rgba(p.dark), 1);
    } else if (p.style === 'slender') {
      roundRect(g, cx - wt - 4, top - 4, (wt + 4) * 2, 6, 2, rgba(p.trim), rgba(shade(p.trim, -0.5)), 1);
    } else if (p.style === 'metal') {
      ellipse(g, cx, top - 1, wt + 4, 5, rgba(shade(p.body, 0.25)), rgba(p.dark), 1.2);
      for (let i = 0; i < 2; i++) ellipse(g, cx, top + 10 + i * 10, wt + 2 + i * 2, 3, 'rgba(0,0,0,0)', rgba(p.trim, 0.9), 1.6);
    } else {
      roundRect(g, cx - wt - 5, top - 5, (wt + 5) * 2, 7, 2, rgba(shade(p.body, 0.2)), rgba(p.dark), 1);
    }
  }

  // level ornaments
  if (level >= 1) {
    line(g, cx - wb + 2, fTop - 3, cx + wb - 2, fTop - 3, rgba(p.trim), 2.5);
  }
  if (level >= 2) {
    // banners on both sides
    for (const side of [-1, 1]) {
      const bx = cx + side * (wt + 1);
      line(g, bx, top + 2, bx, top - 16, '#3b2a1a', 1.5);
      poly(g, [bx, top - 16, bx + side * 11, top - 13, bx, top - 9], rgba(p.accent), rgba(shade(p.accent, -0.5)), 0.8);
    }
  }
  if (level >= 3) {
    // golden gem emblem
    glow(g, cx, fTop - h * 0.15, 10, p.trim, 0.55);
    poly(g, [cx, fTop - h * 0.15 - 6, cx + 5, fTop - h * 0.15, cx, fTop - h * 0.15 + 6, cx - 5, fTop - h * 0.15], rgba(shade(p.accent, 0.3)), rgba(p.trim), 1.5);
  }
}

function drawWeapon(g: Ctx, id: TowerId): void {
  const c = 32;
  switch (id) {
    case 'archer': {
      // archer figure with bow facing right
      ellipse(g, c - 2, c + 2, 8, 9, rgba(0x2f6b2f), '#1b3d1b', 1);
      circle(g, c - 2, c - 6, 5.5, '#e8b98a', '#7a5233', 1);
      poly(g, [c - 8, c - 7, c - 2, c - 15, c + 4, c - 7], '#3f7d3a', '#1b3d1b', 1);
      g.beginPath();
      g.arc(c + 6, c, 11, -1.2, 1.2);
      g.strokeStyle = '#7a4a1f';
      g.lineWidth = 2.5;
      g.stroke();
      line(g, c + 6 + 11 * Math.cos(-1.2), c + 11 * Math.sin(-1.2), c + 6 + 11 * Math.cos(1.2), c + 11 * Math.sin(1.2), '#eee', 0.8);
      line(g, c, c, c + 18, c, '#c9a36b', 1.5);
      poly(g, [c + 18, c - 2.5, c + 22, c, c + 18, c + 2.5], '#ccc');
      break;
    }
    case 'cannon': {
      roundRect(g, c - 10, c - 8, 16, 16, 4, vGrad(g, c - 8, c + 8, [[0, '#6b6f75'], [1, '#2e3034']]), '#1d1f22', 1);
      roundRect(g, c - 4, c - 6, 26, 12, 4, vGrad(g, c - 6, c + 6, [[0, '#5a5e64'], [0.4, '#9aa0a8'], [1, '#2a2c30']]), '#15171a', 1.2);
      roundRect(g, c + 18, c - 7.5, 6, 15, 2, '#3a3d42', '#15171a', 1);
      circle(g, c + 23, c, 3.5, '#0c0c0e');
      line(g, c + 4, c - 6, c + 4, c + 6, '#b8860b', 2);
      break;
    }
    case 'mage': {
      glow(g, c, c, 20, 0xb57bff, 0.7);
      circle(g, c, c, 9, rGrad(g, c - 3, c - 3, 1, 10, [[0, '#ffffff'], [0.35, '#e0b3ff'], [1, '#7b2cbf']]), '#4c1d95', 1.2);
      g.strokeStyle = 'rgba(240,220,255,0.8)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(c, c, 15, 5, 0.4, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        circle(g, c + Math.cos(a) * 15, c + Math.sin(a) * 15, 1.6, '#fff');
      }
      break;
    }
    case 'frost': {
      glow(g, c, c, 18, 0x7dd3fc, 0.6);
      const shards = [[0, -16, 4], [-10, -6, 3], [10, -8, 3], [-6, 6, 3], [7, 5, 3]];
      for (const [dx, dy, w] of shards) {
        poly(g, [c + dx, c + dy - 6, c + dx + w, c + dy + 4, c + dx, c + dy + 8, c + dx - w, c + dy + 4],
          vGrad(g, c + dy - 6, c + dy + 8, [[0, '#ffffff'], [0.5, '#a5e8ff'], [1, '#3b9ad1']]), '#2a6f99', 1);
      }
      poly(g, [c, c - 20, c + 6, c, c, c + 10, c - 6, c], vGrad(g, c - 20, c + 10, [[0, '#ffffff'], [0.6, '#b8f0ff'], [1, '#4aa8de']]), '#1f6a95', 1.2);
      break;
    }
    case 'poison': {
      ellipse(g, c, c + 6, 14, 6, '#20251c');
      poly(g, [c - 13, c - 4, c + 13, c - 4, c + 10, c + 8, c - 10, c + 8], vGrad(g, c - 4, c + 8, [[0, '#4a4f45'], [1, '#1d201a']]), '#111', 1.2);
      ellipse(g, c, c - 4, 13, 4.5, rGrad(g, c, c - 4, 1, 13, [[0, '#d9ff7a'], [1, '#4f9a12']]), '#2b4a0e', 1);
      circle(g, c - 4, c - 6, 2.5, 'rgba(220,255,150,0.9)');
      circle(g, c + 5, c - 5, 1.8, 'rgba(220,255,150,0.8)');
      glow(g, c, c - 6, 16, 0x9bf04a, 0.35);
      break;
    }
    case 'lightning': {
      line(g, c, c + 10, c, c - 4, '#8a5a2b', 4);
      for (let i = 0; i < 3; i++) ellipse(g, c, c + 6 - i * 5, 7 - i, 2.2, 'rgba(0,0,0,0)', '#d58a3a', 1.6);
      glow(g, c, c - 10, 20, 0x9be7ff, 0.7);
      circle(g, c, c - 10, 8, rGrad(g, c - 2, c - 12, 1, 9, [[0, '#ffffff'], [0.5, '#bdf3ff'], [1, '#2aa7d6']]), '#1b6d8f', 1.2);
      g.strokeStyle = '#fff6a0';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(c - 12, c - 18);
      g.lineTo(c - 6, c - 12);
      g.lineTo(c - 10, c - 10);
      g.lineTo(c - 3, c - 4);
      g.stroke();
      break;
    }
    case 'sniper': {
      ellipse(g, c - 4, c + 2, 7, 8, '#7c2d12', '#3b1306', 1);
      circle(g, c - 4, c - 6, 5, '#e2b08a', '#6b4226', 1);
      roundRect(g, c - 10, c - 11, 12, 4, 2, '#3b2a1a');
      roundRect(g, c - 6, c - 2.5, 30, 4, 1.5, hGrad(g, c - 6, c + 24, [[0, '#5b3a1e'], [0.4, '#4a4f57'], [1, '#2a2d31']]), '#111', 1);
      roundRect(g, c + 2, c - 6, 9, 3, 1, '#222');
      circle(g, c + 11, c - 4.5, 1.6, '#7fd8ff');
      break;
    }
    case 'fire': {
      ellipse(g, c, c + 8, 13, 5, '#1c1414');
      poly(g, [c - 13, c, c + 13, c, c + 9, c + 9, c - 9, c + 9], vGrad(g, c, c + 9, [[0, '#6b4a3a'], [1, '#2a1c16']]), '#120c0a', 1.2);
      glow(g, c, c - 6, 22, 0xff7a1a, 0.7);
      poly(g, [c - 10, c, c - 6, c - 14, c - 2, c - 6, c + 1, c - 20, c + 5, c - 8, c + 8, c - 15, c + 10, c],
        vGrad(g, c - 20, c, [[0, '#fff2a8'], [0.4, '#ffb02e'], [1, '#e8430e']]));
      poly(g, [c - 5, c, c - 2, c - 9, c + 1, c - 4, c + 4, c - 10, c + 6, c], 'rgba(255,255,220,0.9)');
      break;
    }
  }
}

// ======================================================================= ENEMIES
interface HumanoidOpts {
  skin: number;
  cloth: number;
  cloth2?: number;
  head: 'goblin' | 'skull' | 'orc' | 'helmet' | 'hood' | 'troll' | 'demon' | 'lich';
  weapon: 'dagger' | 'sword' | 'axe' | 'club' | 'staff' | 'trident' | 'spikedclub' | 'skullstaff';
  shield?: boolean;
  crown?: boolean;
  wide?: number;
  plate?: boolean;
  wings?: boolean;
  bones?: boolean;
}

function drawHumanoid(g: Ctx, cx: number, cy: number, s: number, frame: number, o: HumanoidOpts): void {
  const wide = o.wide ?? 1;
  const step = frame === 0 ? 1 : -1;
  const skinC = rgba(o.skin);
  const skinD = rgba(shade(o.skin, -0.45));
  const cloth = o.cloth;
  // legs
  const legY = cy + s * 0.55;
  const legCol = o.bones ? '#e6e0cc' : rgba(shade(o.cloth2 ?? cloth, -0.35));
  line(g, cx - s * 0.22 * wide, cy + s * 0.25, cx - s * 0.25 * wide + step * s * 0.18, legY + s * 0.32, legCol, s * (o.bones ? 0.12 : 0.22));
  line(g, cx + s * 0.22 * wide, cy + s * 0.25, cx + s * 0.25 * wide - step * s * 0.18, legY + s * 0.32, legCol, s * (o.bones ? 0.12 : 0.22));
  ellipse(g, cx - s * 0.25 * wide + step * s * 0.18, legY + s * 0.36, s * 0.16, s * 0.09, '#2b1d12');
  ellipse(g, cx + s * 0.25 * wide - step * s * 0.18, legY + s * 0.36, s * 0.16, s * 0.09, '#2b1d12');

  if (o.wings) {
    for (const side of [-1, 1]) {
      poly(g, [cx + side * s * 0.2, cy - s * 0.2, cx + side * s * 1.0, cy - s * (0.9 + frame * 0.15), cx + side * s * 0.85, cy - s * 0.1, cx + side * s * 0.6, cy + s * 0.15],
        rgba(shade(cloth, -0.35), 0.95), rgba(shade(cloth, -0.6)), 1);
    }
  }

  // body
  const bodyGrad = vGrad(g, cy - s * 0.4, cy + s * 0.5, [[0, rgba(shade(cloth, 0.2))], [1, rgba(shade(cloth, -0.35))]]);
  if (o.bones) {
    // ribcage
    ellipse(g, cx, cy, s * 0.32, s * 0.42, 'rgba(20,16,12,0.6)');
    for (let i = 0; i < 4; i++) line(g, cx - s * 0.3, cy - s * 0.25 + i * s * 0.16, cx + s * 0.3, cy - s * 0.25 + i * s * 0.16, '#e6e0cc', s * 0.08);
    line(g, cx, cy - s * 0.4, cx, cy + s * 0.35, '#e6e0cc', s * 0.1);
  } else {
    ellipse(g, cx, cy, s * 0.48 * wide, s * 0.55, bodyGrad, rgba(shade(cloth, -0.6)), Math.max(1, s * 0.06));
    if (o.plate) {
      ellipse(g, cx, cy - s * 0.05, s * 0.36 * wide, s * 0.36, vGrad(g, cy - s * 0.4, cy + s * 0.3, [[0, '#f1f5f9'], [0.5, '#94a3b8'], [1, '#475569']]), '#334155', 1);
      line(g, cx, cy - s * 0.38, cx, cy + s * 0.28, 'rgba(51,65,85,0.6)', 1);
    }
    if (o.cloth2) line(g, cx - s * 0.45 * wide, cy + s * 0.15, cx + s * 0.45 * wide, cy + s * 0.15, rgba(o.cloth2), s * 0.12);
  }

  // back arm
  const armSwing = step * s * 0.12;
  line(g, cx - s * 0.38 * wide, cy - s * 0.15, cx - s * 0.55 * wide - armSwing, cy + s * 0.25, o.bones ? '#e6e0cc' : skinD, s * 0.16);

  // head
  const hy = cy - s * 0.62;
  const hr = s * 0.36;
  switch (o.head) {
    case 'goblin':
      poly(g, [cx - hr * 0.8, hy - hr * 0.1, cx - hr * 2.0, hy - hr * 0.7, cx - hr * 0.6, hy + hr * 0.3], skinC, skinD, 1);
      poly(g, [cx + hr * 0.8, hy - hr * 0.1, cx + hr * 2.0, hy - hr * 0.7, cx + hr * 0.6, hy + hr * 0.3], skinC, skinD, 1);
      circle(g, cx, hy, hr, skinC, skinD, 1);
      circle(g, cx + hr * 0.35, hy - hr * 0.1, hr * 0.22, '#ffe066');
      circle(g, cx + hr * 0.4, hy - hr * 0.1, hr * 0.1, '#111');
      break;
    case 'skull':
      circle(g, cx, hy, hr, '#efe9d6', '#8a836e', 1);
      circle(g, cx + hr * 0.3, hy - hr * 0.1, hr * 0.25, '#1a1410');
      circle(g, cx - hr * 0.25, hy - hr * 0.1, hr * 0.22, '#1a1410');
      circle(g, cx + hr * 0.3, hy - hr * 0.1, hr * 0.09, '#ff4d4d');
      line(g, cx - hr * 0.2, hy + hr * 0.55, cx + hr * 0.5, hy + hr * 0.55, '#8a836e', 1);
      break;
    case 'orc':
    case 'troll':
      circle(g, cx, hy, hr * (o.head === 'troll' ? 1.15 : 1), skinC, skinD, 1);
      poly(g, [cx + hr * 0.2, hy + hr * 0.35, cx + hr * 0.3, hy - hr * 0.05, cx + hr * 0.45, hy + hr * 0.35], '#fffbe6');
      poly(g, [cx + hr * 0.65, hy + hr * 0.3, cx + hr * 0.72, hy - hr * 0.05, cx + hr * 0.85, hy + hr * 0.3], '#fffbe6');
      line(g, cx + hr * 0.1, hy - hr * 0.35, cx + hr * 0.75, hy - hr * 0.2, skinD, s * 0.08);
      circle(g, cx + hr * 0.45, hy - hr * 0.12, hr * 0.13, '#ffef5a');
      if (o.head === 'troll') {
        circle(g, cx + hr * 0.95, hy + hr * 0.05, hr * 0.28, rgba(shade(o.skin, -0.15)));
      }
      break;
    case 'helmet':
      circle(g, cx, hy, hr, vGrad(g, hy - hr, hy + hr, [[0, '#f8fafc'], [0.5, '#a3b1c2'], [1, '#475569']]), '#334155', 1.2);
      roundRect(g, cx, hy - hr * 0.2, hr * 0.95, hr * 0.25, hr * 0.1, '#0f172a');
      poly(g, [cx - hr * 0.2, hy - hr * 0.9, cx - hr * 1.2, hy - hr * 1.6, cx - hr * 0.9, hy - hr * 0.5], '#dc2626', '#7f1d1d', 1);
      break;
    case 'hood':
      circle(g, cx, hy, hr * 1.05, rgba(shade(cloth, -0.1)), rgba(shade(cloth, -0.6)), 1);
      ellipse(g, cx + hr * 0.3, hy + hr * 0.1, hr * 0.55, hr * 0.6, '#140a1f');
      circle(g, cx + hr * 0.45, hy, hr * 0.12, '#f0abfc');
      circle(g, cx + hr * 0.15, hy, hr * 0.12, '#f0abfc');
      poly(g, [cx - hr * 0.9, hy - hr * 0.3, cx - hr * 0.2, hy - hr * 1.7, cx + hr * 0.6, hy - hr * 0.7], rgba(shade(cloth, -0.05)), rgba(shade(cloth, -0.6)), 1);
      break;
    case 'demon':
      circle(g, cx, hy, hr, skinC, skinD, 1);
      for (const side of [-1, 1]) {
        poly(g, [cx + side * hr * 0.4, hy - hr * 0.6, cx + side * hr * 1.2, hy - hr * 1.7, cx + side * hr * 0.8, hy - hr * 0.4], '#2b1b1b', '#000', 1);
      }
      circle(g, cx + hr * 0.4, hy - hr * 0.1, hr * 0.17, '#ffe600');
      circle(g, cx - hr * 0.1, hy - hr * 0.1, hr * 0.15, '#ffe600');
      line(g, cx - hr * 0.2, hy + hr * 0.45, cx + hr * 0.6, hy + hr * 0.4, '#3b0a0a', 1.5);
      break;
    case 'lich':
      circle(g, cx, hy, hr * 1.1, rgba(shade(cloth, -0.2)), rgba(shade(cloth, -0.6)), 1);
      circle(g, cx + hr * 0.2, hy + hr * 0.1, hr * 0.7, '#e7e2d0', '#6b6555', 1);
      glow(g, cx + hr * 0.45, hy, hr * 0.5, 0x7cf2ff, 0.9);
      circle(g, cx + hr * 0.45, hy, hr * 0.14, '#cffcff');
      circle(g, cx, hy, hr * 0.14, '#cffcff');
      break;
  }
  if (o.crown) {
    const cy2 = hy - hr * 1.0;
    poly(g, [cx - hr * 0.7, cy2 + hr * 0.3, cx - hr * 0.7, cy2 - hr * 0.3, cx - hr * 0.35, cy2, cx, cy2 - hr * 0.5, cx + hr * 0.35, cy2, cx + hr * 0.7, cy2 - hr * 0.3, cx + hr * 0.7, cy2 + hr * 0.3],
      vGrad(g, cy2 - hr * 0.5, cy2 + hr * 0.3, [[0, '#fff3b0'], [1, '#c99a1a']]), '#7a5a0a', 1);
    circle(g, cx, cy2 + hr * 0.05, hr * 0.12, '#e11d48');
  }

  // front arm + weapon
  const hx = cx + s * 0.55 * wide + armSwing;
  const hyArm = cy + s * 0.1;
  line(g, cx + s * 0.35 * wide, cy - s * 0.15, hx, hyArm, o.bones ? '#e6e0cc' : skinC, s * 0.17);
  switch (o.weapon) {
    case 'dagger':
      line(g, hx, hyArm, hx + s * 0.45, hyArm - s * 0.3, '#d1d5db', s * 0.1);
      break;
    case 'sword':
      line(g, hx, hyArm, hx + s * 0.25, hyArm - s * 0.9, '#e5e7eb', s * 0.12);
      line(g, hx - s * 0.15, hyArm - s * 0.05, hx + s * 0.2, hyArm - s * 0.12, '#a16207', s * 0.1);
      break;
    case 'axe':
      line(g, hx, hyArm + s * 0.2, hx + s * 0.15, hyArm - s * 0.9, '#7c4a1e', s * 0.11);
      poly(g, [hx + s * 0.1, hyArm - s * 0.85, hx + s * 0.6, hyArm - s * 1.0, hx + s * 0.55, hyArm - s * 0.45, hx + s * 0.12, hyArm - s * 0.55], '#cbd5e1', '#475569', 1);
      break;
    case 'club':
    case 'spikedclub':
      line(g, hx, hyArm + s * 0.15, hx + s * 0.35, hyArm - s * 0.85, '#6b4423', s * 0.18);
      circle(g, hx + s * 0.38, hyArm - s * 0.9, s * 0.22, '#7a5230', '#3b2412', 1);
      if (o.weapon === 'spikedclub') {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          line(g, hx + s * 0.38 + Math.cos(a) * s * 0.2, hyArm - s * 0.9 + Math.sin(a) * s * 0.2, hx + s * 0.38 + Math.cos(a) * s * 0.34, hyArm - s * 0.9 + Math.sin(a) * s * 0.34, '#cbd5e1', s * 0.06);
        }
      }
      break;
    case 'staff':
    case 'skullstaff':
      line(g, hx, hyArm + s * 0.5, hx + s * 0.1, hyArm - s * 1.0, '#4a2c12', s * 0.1);
      if (o.weapon === 'skullstaff') {
        circle(g, hx + s * 0.1, hyArm - s * 1.1, s * 0.2, '#efe9d6', '#6b6555', 1);
        glow(g, hx + s * 0.1, hyArm - s * 1.1, s * 0.45, 0x7cf2ff, 0.6);
      } else {
        glow(g, hx + s * 0.1, hyArm - s * 1.05, s * 0.45, 0xd946ef, 0.8);
        circle(g, hx + s * 0.1, hyArm - s * 1.05, s * 0.14, '#fae8ff');
      }
      break;
    case 'trident':
      line(g, hx, hyArm + s * 0.4, hx + s * 0.2, hyArm - s * 1.0, '#27272a', s * 0.1);
      for (const dx of [-0.15, 0.05, 0.25]) line(g, hx + s * dx + s * 0.08, hyArm - s * 0.95, hx + s * dx + s * 0.1, hyArm - s * 1.25, '#a1a1aa', s * 0.07);
      line(g, hx - s * 0.05, hyArm - s * 0.95, hx + s * 0.4, hyArm - s * 0.92, '#a1a1aa', s * 0.07);
      break;
  }
  if (o.shield) {
    ellipse(g, cx + s * 0.2, cy + s * 0.05, s * 0.32, s * 0.42, vGrad(g, cy - s * 0.4, cy + s * 0.5, [[0, '#3b82f6'], [1, '#1e3a8a']]), '#e5e7eb', s * 0.07);
    line(g, cx + s * 0.2, cy - s * 0.25, cx + s * 0.2, cy + s * 0.35, '#fbbf24', s * 0.07);
  }
}

function drawQuadruped(g: Ctx, cx: number, cy: number, s: number, frame: number, body: number, opts: { wings?: boolean; horns?: boolean; tail?: boolean; scale?: boolean; belly?: number }): void {
  const step = frame === 0 ? 1 : -1;
  const dark = rgba(shade(body, -0.45));
  // tail
  if (opts.tail) {
    g.beginPath();
    g.moveTo(cx - s * 0.7, cy);
    g.quadraticCurveTo(cx - s * 1.3, cy - s * 0.1 * step, cx - s * 1.45, cy + s * 0.35);
    g.strokeStyle = rgba(shade(body, -0.15));
    g.lineWidth = s * 0.18;
    g.lineCap = 'round';
    g.stroke();
    poly(g, [cx - s * 1.45, cy + s * 0.2, cx - s * 1.7, cy + s * 0.45, cx - s * 1.35, cy + s * 0.5], dark);
  }
  // far legs
  line(g, cx - s * 0.45, cy + s * 0.2, cx - s * 0.5 - step * s * 0.18, cy + s * 0.7, dark, s * 0.17);
  line(g, cx + s * 0.45, cy + s * 0.2, cx + s * 0.5 + step * s * 0.18, cy + s * 0.7, dark, s * 0.17);
  if (opts.wings) {
    poly(g, [cx - s * 0.1, cy - s * 0.25, cx - s * 0.6, cy - s * (1.25 + frame * 0.2), cx - s * 1.2, cy - s * (0.9 + frame * 0.15), cx - s * 0.75, cy - s * 0.15],
      rgba(shade(body, -0.25), 0.95), dark, 1.2);
  }
  // body
  ellipse(g, cx, cy, s * 0.8, s * 0.42, vGrad(g, cy - s * 0.42, cy + s * 0.42, [[0, rgba(shade(body, 0.2))], [1, rgba(shade(body, -0.35))]]), dark, 1.2);
  if (opts.belly !== undefined) ellipse(g, cx + s * 0.05, cy + s * 0.18, s * 0.55, s * 0.18, rgba(opts.belly));
  if (opts.scale) for (let i = 0; i < 5; i++) poly(g, [cx - s * 0.5 + i * s * 0.25, cy - s * 0.38, cx - s * 0.4 + i * s * 0.25, cy - s * 0.58, cx - s * 0.3 + i * s * 0.25, cy - s * 0.38], dark);
  // near legs
  line(g, cx - s * 0.35, cy + s * 0.25, cx - s * 0.35 + step * s * 0.2, cy + s * 0.75, rgba(shade(body, -0.2)), s * 0.19);
  line(g, cx + s * 0.55, cy + s * 0.25, cx + s * 0.55 - step * s * 0.2, cy + s * 0.75, rgba(shade(body, -0.2)), s * 0.19);
  // neck & head
  line(g, cx + s * 0.6, cy - s * 0.1, cx + s * 0.95, cy - s * 0.45, rgba(body), s * 0.3);
  ellipse(g, cx + s * 1.1, cy - s * 0.5, s * 0.34, s * 0.24, rgba(shade(body, 0.1)), dark, 1);
  poly(g, [cx + s * 1.25, cy - s * 0.6, cx + s * 1.6, cy - s * 0.48, cx + s * 1.25, cy - s * 0.36], rgba(shade(body, 0.05)), dark, 1);
  circle(g, cx + s * 1.18, cy - s * 0.58, s * 0.07, '#ffe14d');
  if (opts.horns) {
    poly(g, [cx + s * 0.95, cy - s * 0.65, cx + s * 0.75, cy - s * 1.05, cx + s * 1.05, cy - s * 0.7], '#f5f0e1', '#6b6555', 1);
  } else {
    poly(g, [cx + s * 0.95, cy - s * 0.65, cx + s * 0.92, cy - s * 0.95, cx + s * 1.1, cy - s * 0.7], rgba(shade(body, -0.1)), dark, 1);
  }
  if (opts.wings) {
    poly(g, [cx + s * 0.1, cy - s * 0.3, cx + s * 0.25, cy - s * (1.3 + frame * 0.25), cx - s * 0.5, cy - s * (1.05 + frame * 0.2), cx - s * 0.4, cy - s * 0.2],
      rgba(shade(body, -0.05), 0.95), dark, 1.2);
    for (let i = 0; i < 3; i++) line(g, cx + s * 0.15, cy - s * 0.35, cx - s * 0.35 + i * s * 0.25, cy - s * (1.05 + frame * 0.2) + i * s * 0.05, dark, 1);
  }
}

function drawEnemy(g: Ctx, id: EnemyId, frame: number, W: number, H: number): void {
  const d = ENEMIES[id];
  const s = d.size;
  const cx = W / 2;
  const cy = H / 2 + s * 0.15;
  switch (id) {
    case 'goblin':
      drawHumanoid(g, cx, cy, s, frame, { skin: 0x6dbb3c, cloth: 0x7a5232, cloth2: 0x4a2f19, head: 'goblin', weapon: 'dagger', wide: 0.9 });
      break;
    case 'skeleton':
      drawHumanoid(g, cx, cy, s, frame, { skin: 0xe6e0cc, cloth: 0x5a5146, head: 'skull', weapon: 'sword', bones: true });
      break;
    case 'orc':
      drawHumanoid(g, cx, cy, s, frame, { skin: 0x4f8a3a, cloth: 0x6b4423, cloth2: 0x8b1e1e, head: 'orc', weapon: 'axe', wide: 1.15 });
      break;
    case 'knight':
      drawHumanoid(g, cx, cy, s, frame, { skin: 0xb8c4d4, cloth: 0x8090a6, cloth2: 0xb91c1c, head: 'helmet', weapon: 'sword', shield: true, plate: true });
      break;
    case 'darkMage':
      drawHumanoid(g, cx, cy, s, frame, { skin: 0xc9a2e8, cloth: 0x5b21b6, cloth2: 0xf59e0b, head: 'hood', weapon: 'staff' });
      break;
    case 'troll':
      drawHumanoid(g, cx, cy, s, frame, { skin: 0x6f8f7b, cloth: 0x6b5a45, cloth2: 0x3f3324, head: 'troll', weapon: 'club', wide: 1.3 });
      break;
    case 'demon':
      drawHumanoid(g, cx, cy, s, frame, { skin: 0xc62828, cloth: 0x7f1d1d, cloth2: 0x111111, head: 'demon', weapon: 'trident', wings: true, wide: 1.1 });
      break;
    case 'trollWarlord':
      drawHumanoid(g, cx, cy, s, frame, { skin: 0x557a63, cloth: 0x52463a, cloth2: 0xb45309, head: 'troll', weapon: 'spikedclub', wide: 1.35, crown: true, plate: true });
      break;
    case 'lichKing':
      glow(g, cx, cy, s * 1.3, 0x7c3aed, 0.35);
      drawHumanoid(g, cx, cy, s, frame, { skin: 0xe7e2d0, cloth: 0x3b0764, cloth2: 0x22d3ee, head: 'lich', weapon: 'skullstaff', crown: true, wide: 1.1 });
      break;
    case 'wolf': {
      drawQuadruped(g, cx - s * 0.25, cy + s * 0.25, s * 0.85, frame, 0x8b8070, { tail: true, belly: 0xc8beb0 });
      // goblin rider
      drawHumanoid(g, cx - s * 0.3, cy - s * 0.35, s * 0.55, 0, { skin: 0x6dbb3c, cloth: 0x7a5232, head: 'goblin', weapon: 'sword', wide: 0.9 });
      break;
    }
    case 'wyvern':
      drawQuadruped(g, cx - s * 0.3, cy, s * 0.8, frame, 0x2f8f83, { wings: true, tail: true, scale: true, belly: 0xa7e3c8 });
      break;
    case 'dragon':
      glow(g, cx, cy, s * 1.4, 0xff4d00, 0.25);
      drawQuadruped(g, cx - s * 0.3, cy + s * 0.1, s * 0.85, frame, 0x9f1239, { wings: true, tail: true, horns: true, scale: true, belly: 0xfbbf24 });
      break;
  }
}

// ======================================================================= DECOR
function drawDecor(g: Ctx, kind: DecorKind, theme: MapTheme, W: number, H: number, variant: number): void {
  const cx = W / 2;
  const by = H - 6;
  const rnd = artRng(variant * 97 + kind.length * 13);
  const treeShadow = () => ellipse(g, cx, by, W * 0.32, 5, 'rgba(0,0,0,0.28)');
  switch (kind) {
    case 'tree': {
      treeShadow();
      line(g, cx, by, cx, by - 22, '#5d3b1c', 6);
      const cols = theme === 'grass' ? [0x3f8f2f, 0x5fb33f, 0x86d04f] : [0x2f6b2a, 0x3f8536, 0x5aa24a];
      for (let i = 0; i < 3; i++) {
        const r = 14 - i * 2.5;
        const y = by - 30 - i * 6;
        circle(g, cx + (i - 1) * 3, y, r, rGrad(g, cx - 4, y - 5, 2, r + 4, [[0, rgba(cols[2])], [0.6, rgba(cols[1])], [1, rgba(cols[0])]]), rgba(shade(cols[0], -0.4)), 1);
      }
      for (let i = 0; i < 4; i++) circle(g, cx - 8 + rnd() * 16, by - 44 + rnd() * 20, 1.6, 'rgba(255,255,255,0.25)');
      if (theme === 'grass' && rnd() < 0.5) for (let i = 0; i < 3; i++) circle(g, cx - 8 + rnd() * 16, by - 40 + rnd() * 16, 2, '#e5484d');
      break;
    }
    case 'pine':
    case 'snowpine': {
      treeShadow();
      line(g, cx, by, cx, by - 12, '#4a2e15', 5);
      const col = kind === 'pine' ? 0x1f5c3a : 0x2c5e48;
      for (let i = 0; i < 4; i++) {
        const y = by - 10 - i * 11;
        const w = 17 - i * 3.5;
        poly(g, [cx - w, y, cx, y - 18, cx + w, y], vGrad(g, y - 18, y, [[0, rgba(shade(col, 0.25))], [1, rgba(shade(col, -0.25))]]), rgba(shade(col, -0.5)), 1);
        if (kind === 'snowpine') poly(g, [cx - w * 0.6, y - 7, cx, y - 18, cx + w * 0.6, y - 7, cx + w * 0.2, y - 9, cx - w * 0.3, y - 8], 'rgba(255,255,255,0.92)');
      }
      break;
    }
    case 'deadtree': {
      treeShadow();
      g.strokeStyle = '#3b2d26';
      g.lineCap = 'round';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(cx, by);
      g.lineTo(cx + 2, by - 30);
      g.stroke();
      g.lineWidth = 2.5;
      for (const [a, b, c2, d2] of [[2, -22, -12, -36], [2, -26, 14, -40], [-5, -30, -9, -46], [8, -34, 12, -48]]) {
        g.beginPath();
        g.moveTo(cx + a, by + b);
        g.lineTo(cx + c2, by + d2);
        g.stroke();
      }
      break;
    }
    case 'rock':
    case 'boulder': {
      const big = kind === 'boulder';
      const r = big ? 14 : 6;
      ellipse(g, cx, by, r * 1.2, r * 0.4, 'rgba(0,0,0,0.25)');
      const col = theme === 'snow' ? 0x9aa6b5 : theme === 'volcano' || theme === 'dragon' ? 0x4a4040 : 0x8c8a85;
      poly(g, [cx - r * 1.1, by, cx - r * 0.9, by - r * 0.9, cx - r * 0.2, by - r * 1.4, cx + r * 0.7, by - r * 1.1, cx + r * 1.1, by - r * 0.2, cx + r * 0.8, by + 1],
        vGrad(g, by - r * 1.4, by, [[0, rgba(shade(col, 0.3))], [1, rgba(shade(col, -0.35))]]), rgba(shade(col, -0.55)), 1);
      if (theme === 'snow') poly(g, [cx - r * 0.85, by - r * 0.85, cx - r * 0.2, by - r * 1.35, cx + r * 0.65, by - r * 1.05, cx, by - r * 0.9], 'rgba(255,255,255,0.9)');
      if (theme === 'grass' || theme === 'forest') if (big) circle(g, cx - r * 0.3, by - r * 0.4, r * 0.35, 'rgba(90,150,60,0.5)');
      break;
    }
    case 'crystal':
    case 'icecrystal': {
      const col = kind === 'icecrystal' ? 0x9be7ff : theme === 'dragon' ? 0xff4fa3 : 0xa78bfa;
      glow(g, cx, by - 14, 20, col, 0.5);
      ellipse(g, cx, by, 12, 4, 'rgba(0,0,0,0.25)');
      const shards = [[-7, 16, 4], [0, 26, 5], [7, 18, 4], [-3, 12, 3]];
      for (const [dx, h, w] of shards) {
        poly(g, [cx + dx - w, by, cx + dx - w * 0.8, by - h * 0.7, cx + dx, by - h, cx + dx + w * 0.8, by - h * 0.7, cx + dx + w, by],
          vGrad(g, by - h, by, [[0, rgba(shade(col, 0.6))], [0.5, rgba(col)], [1, rgba(shade(col, -0.4))]]), rgba(shade(col, -0.5)), 1);
      }
      break;
    }
    case 'obsidian': {
      ellipse(g, cx, by, 14, 4, 'rgba(0,0,0,0.3)');
      poly(g, [cx - 12, by, cx - 8, by - 20, cx - 1, by - 28, cx + 6, by - 16, cx + 12, by], vGrad(g, by - 28, by, [[0, '#4b3b5c'], [1, '#120c18']]), '#05030a', 1);
      line(g, cx - 2, by - 24, cx + 3, by - 6, 'rgba(255,90,40,0.7)', 1.5);
      break;
    }
    case 'lavarock': {
      ellipse(g, cx, by, 14, 4, 'rgba(0,0,0,0.3)');
      poly(g, [cx - 13, by, cx - 10, by - 12, cx - 2, by - 17, cx + 9, by - 13, cx + 13, by], vGrad(g, by - 17, by, [[0, '#5a4440'], [1, '#231816']]), '#120a08', 1);
      glow(g, cx, by - 8, 10, 0xff6a00, 0.5);
      line(g, cx - 7, by - 6, cx + 6, by - 9, '#ffb347', 1.5);
      break;
    }
    case 'bush': {
      ellipse(g, cx, by, 13, 4, 'rgba(0,0,0,0.25)');
      const col = theme === 'snow' ? 0x5b7d6b : 0x3f8f3a;
      for (const [dx, dy, r] of [[-7, -6, 7], [6, -6, 7], [0, -11, 8]]) circle(g, cx + dx, by + dy, r, rGrad(g, cx + dx - 2, by + dy - 3, 1, r, [[0, rgba(shade(col, 0.35))], [1, rgba(col)]]), rgba(shade(col, -0.45)), 1);
      if (rnd() < 0.5) for (let i = 0; i < 3; i++) circle(g, cx - 8 + rnd() * 16, by - 14 + rnd() * 10, 1.5, '#f6d860');
      break;
    }
    case 'flower': {
      const cols = ['#ff6b8b', '#ffd23f', '#ffffff', '#b48cff', '#ff9f43'];
      for (let i = 0; i < 4; i++) {
        const x = cx - 6 + rnd() * 12;
        const y = by - 2 - rnd() * 8;
        line(g, x, y, x, y + 4, '#3b7d2a', 1);
        circle(g, x, y, 1.8, cols[Math.floor(rnd() * cols.length)]);
      }
      break;
    }
    case 'grass': {
      const col = theme === 'snow' ? '#8fa89a' : theme === 'volcano' || theme === 'dragon' ? '#6b5a3a' : theme === 'forest' ? '#2f6b2a' : '#4c9a2f';
      for (let i = 0; i < 6; i++) {
        const x = cx - 7 + i * 2.8;
        line(g, x, by, x + (rnd() - 0.5) * 6, by - 6 - rnd() * 6, col, 1.3);
      }
      break;
    }
    case 'mushroom': {
      for (let i = 0; i < 2; i++) {
        const x = cx - 4 + i * 7;
        const y = by - 2 - i * 2;
        line(g, x, y, x, y - 5, '#f1e7d0', 2.5);
        ellipse(g, x, y - 6, 4.5, 3, i ? '#d94848' : '#c2410c');
        circle(g, x - 1, y - 7, 0.9, '#fff');
      }
      break;
    }
    case 'bones': {
      line(g, cx - 7, by - 2, cx + 7, by - 5, '#e6e0cc', 2);
      circle(g, cx + 6, by - 7, 3.5, '#e6e0cc', '#8a836e', 0.8);
      circle(g, cx + 7, by - 7.5, 0.9, '#222');
      break;
    }
  }
}

// ======================================================================= ICONS
export type IconKey =
  | 'coin' | 'heart' | 'skull' | 'wave' | 'lock' | 'star' | 'star_empty' | 'pause' | 'play' | 'speed' | 'gear'
  | 'meteor' | 'heal' | 'freeze' | 'reinforce' | 'sword' | 'tower' | 'shield' | 'cross' | 'crown' | 'infinity'
  | 'hammer' | 'spark' | 'target' | 'trophy' | 'close' | 'xp';

function drawIcon(g: Ctx, key: IconKey, S: number): void {
  const c = S / 2;
  const r = S * 0.4;
  switch (key) {
    case 'coin':
      circle(g, c, c, r, rGrad(g, c - r * 0.3, c - r * 0.3, 1, r * 1.2, [[0, '#fff6c2'], [0.5, '#ffcf3a'], [1, '#b7791f']]), '#7a4f0f', S * 0.06);
      circle(g, c, c, r * 0.62, 'rgba(0,0,0,0)', 'rgba(122,79,15,0.6)', S * 0.04);
      g.fillStyle = '#7a4f0f';
      g.font = `bold ${S * 0.45}px Georgia`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('K', c, c + S * 0.02);
      break;
    case 'heart': {
      g.beginPath();
      g.moveTo(c, c + r * 0.9);
      g.bezierCurveTo(c - r * 1.4, c - r * 0.1, c - r * 0.7, c - r * 1.2, c, c - r * 0.45);
      g.bezierCurveTo(c + r * 0.7, c - r * 1.2, c + r * 1.4, c - r * 0.1, c, c + r * 0.9);
      g.fillStyle = rGrad(g, c - r * 0.4, c - r * 0.5, 1, r * 1.4, [[0, '#ff8fa3'], [0.5, '#e11d48'], [1, '#881337']]);
      g.fill();
      g.strokeStyle = '#4c0519';
      g.lineWidth = S * 0.05;
      g.stroke();
      circle(g, c - r * 0.45, c - r * 0.35, r * 0.18, 'rgba(255,255,255,0.7)');
      break;
    }
    case 'skull':
      circle(g, c, c - r * 0.1, r * 0.8, '#efe9d6', '#5b5545', S * 0.05);
      roundRect(g, c - r * 0.45, c + r * 0.4, r * 0.9, r * 0.45, r * 0.1, '#efe9d6', '#5b5545', S * 0.05);
      circle(g, c - r * 0.32, c - r * 0.1, r * 0.22, '#1a1410');
      circle(g, c + r * 0.32, c - r * 0.1, r * 0.22, '#1a1410');
      break;
    case 'wave':
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        const y = c - r * 0.6 + i * r * 0.6;
        g.moveTo(c - r, y);
        g.bezierCurveTo(c - r * 0.5, y - r * 0.4, c, y + r * 0.4, c + r, y - r * 0.1);
        g.strokeStyle = ['#fca5a5', '#ef4444', '#991b1b'][i];
        g.lineWidth = S * 0.11;
        g.lineCap = 'round';
        g.stroke();
      }
      break;
    case 'lock':
      g.beginPath();
      g.arc(c, c - r * 0.2, r * 0.45, Math.PI, 0);
      g.strokeStyle = '#cbd5e1';
      g.lineWidth = S * 0.1;
      g.stroke();
      roundRect(g, c - r * 0.7, c - r * 0.2, r * 1.4, r * 1.1, r * 0.15, vGrad(g, c - r * 0.2, c + r, [[0, '#fcd34d'], [1, '#b45309']]), '#78350f', S * 0.04);
      circle(g, c, c + r * 0.25, r * 0.15, '#451a03');
      break;
    case 'star':
    case 'star_empty': {
      const pts: number[] = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 === 0 ? r : r * 0.45;
        pts.push(c + Math.cos(a) * rr, c + Math.sin(a) * rr * 1.0 + S * 0.03);
      }
      if (key === 'star') poly(g, pts, rGrad(g, c - r * 0.2, c - r * 0.3, 1, r * 1.2, [[0, '#fffbe0'], [0.5, '#fcd34d'], [1, '#d97706']]), '#78350f', S * 0.05);
      else poly(g, pts, 'rgba(30,24,50,0.85)', 'rgba(160,140,200,0.7)', S * 0.05);
      break;
    }
    case 'pause':
      roundRect(g, c - r * 0.6, c - r * 0.7, r * 0.42, r * 1.4, r * 0.1, '#f8f1dc');
      roundRect(g, c + r * 0.18, c - r * 0.7, r * 0.42, r * 1.4, r * 0.1, '#f8f1dc');
      break;
    case 'play':
      poly(g, [c - r * 0.5, c - r * 0.75, c + r * 0.75, c, c - r * 0.5, c + r * 0.75], '#f8f1dc');
      break;
    case 'speed':
      poly(g, [c - r * 0.9, c - r * 0.65, c, c, c - r * 0.9, c + r * 0.65], '#f8f1dc');
      poly(g, [c - r * 0.05, c - r * 0.65, c + r * 0.85, c, c - r * 0.05, c + r * 0.65], '#f8f1dc');
      break;
    case 'gear':
      for (let i = 0; i < 8; i++) {
        g.save();
        g.translate(c, c);
        g.rotate((i * Math.PI) / 4);
        roundRect(g, -r * 0.18, -r * 1.0, r * 0.36, r * 0.5, r * 0.08, '#d6d3d1');
        g.restore();
      }
      circle(g, c, c, r * 0.7, '#d6d3d1', '#57534e', S * 0.04);
      circle(g, c, c, r * 0.28, '#3f3a36');
      break;
    case 'meteor': {
      glow(g, c + r * 0.2, c + r * 0.2, r * 1.1, 0xff7a1a, 0.6);
      poly(g, [c - r, c - r, c + r * 0.1, c - r * 0.1, c - r * 0.1, c + r * 0.1], 'rgba(255,200,80,0.8)');
      poly(g, [c - r * 0.6, c - r * 1.0, c + r * 0.3, c - r * 0.2, c - r * 0.2, c + r * 0.3], 'rgba(255,120,30,0.7)');
      circle(g, c + r * 0.25, c + r * 0.25, r * 0.55, rGrad(g, c + r * 0.1, c + r * 0.1, 1, r * 0.6, [[0, '#ffd27a'], [0.5, '#a0522d'], [1, '#4a2a14']]), '#2a160a', S * 0.04);
      break;
    }
    case 'heal':
      glow(g, c, c, r * 1.1, 0x5eea8a, 0.55);
      roundRect(g, c - r * 0.25, c - r * 0.8, r * 0.5, r * 1.6, r * 0.12, '#d1fae5', '#065f46', S * 0.04);
      roundRect(g, c - r * 0.8, c - r * 0.25, r * 1.6, r * 0.5, r * 0.12, '#d1fae5', '#065f46', S * 0.04);
      roundRect(g, c - r * 0.2, c - r * 0.2, r * 0.4, r * 0.4, 1, '#d1fae5');
      break;
    case 'freeze':
      glow(g, c, c, r * 1.1, 0x7dd3fc, 0.5);
      for (let i = 0; i < 3; i++) {
        g.save();
        g.translate(c, c);
        g.rotate((i * Math.PI) / 3);
        line(g, 0, -r, 0, r, '#e0f2fe', S * 0.08);
        line(g, 0, -r * 0.6, -r * 0.25, -r * 0.85, '#e0f2fe', S * 0.06);
        line(g, 0, -r * 0.6, r * 0.25, -r * 0.85, '#e0f2fe', S * 0.06);
        line(g, 0, r * 0.6, -r * 0.25, r * 0.85, '#e0f2fe', S * 0.06);
        line(g, 0, r * 0.6, r * 0.25, r * 0.85, '#e0f2fe', S * 0.06);
        g.restore();
      }
      break;
    case 'reinforce':
    case 'sword':
      g.save();
      g.translate(c, c);
      for (const rot of key === 'reinforce' ? [-0.75, 0.75] : [0.75]) {
        g.save();
        g.rotate(rot);
        poly(g, [-r * 0.12, -r * 1.0, 0, -r * 1.15, r * 0.12, -r * 1.0, r * 0.12, r * 0.4, -r * 0.12, r * 0.4], '#e5e7eb', '#475569', S * 0.03);
        line(g, -r * 0.4, r * 0.42, r * 0.4, r * 0.42, '#b45309', S * 0.09);
        line(g, 0, r * 0.45, 0, r * 0.85, '#7c2d12', S * 0.09);
        g.restore();
      }
      g.restore();
      break;
    case 'tower':
      poly(g, [c - r * 0.55, c + r, c - r * 0.45, c - r * 0.5, c + r * 0.45, c - r * 0.5, c + r * 0.55, c + r], '#cbd5e1', '#334155', S * 0.04);
      for (let i = 0; i < 3; i++) roundRect(g, c - r * 0.6 + i * r * 0.45, c - r * 0.85, r * 0.3, r * 0.35, 1, '#cbd5e1', '#334155', S * 0.03);
      roundRect(g, c - r * 0.15, c + r * 0.3, r * 0.3, r * 0.7, r * 0.15, '#334155');
      break;
    case 'shield':
      poly(g, [c, c - r, c + r * 0.85, c - r * 0.6, c + r * 0.7, c + r * 0.3, c, c + r, c - r * 0.7, c + r * 0.3, c - r * 0.85, c - r * 0.6],
        vGrad(g, c - r, c + r, [[0, '#60a5fa'], [1, '#1e3a8a']]), '#e5e7eb', S * 0.06);
      line(g, c, c - r * 0.7, c, c + r * 0.7, '#fbbf24', S * 0.07);
      break;
    case 'cross':
      line(g, c - r * 0.7, c - r * 0.7, c + r * 0.7, c + r * 0.7, '#f87171', S * 0.14);
      line(g, c + r * 0.7, c - r * 0.7, c - r * 0.7, c + r * 0.7, '#f87171', S * 0.14);
      break;
    case 'close':
      line(g, c - r * 0.5, c - r * 0.5, c + r * 0.5, c + r * 0.5, '#f8f1dc', S * 0.12);
      line(g, c + r * 0.5, c - r * 0.5, c - r * 0.5, c + r * 0.5, '#f8f1dc', S * 0.12);
      break;
    case 'crown':
      poly(g, [c - r, c + r * 0.5, c - r, c - r * 0.5, c - r * 0.5, c, c, c - r * 0.8, c + r * 0.5, c, c + r, c - r * 0.5, c + r, c + r * 0.5],
        vGrad(g, c - r, c + r * 0.5, [[0, '#fff3b0'], [1, '#c99a1a']]), '#7a5a0a', S * 0.05);
      circle(g, c, c + r * 0.1, r * 0.15, '#e11d48');
      break;
    case 'infinity':
      g.beginPath();
      g.moveTo(c, c);
      g.bezierCurveTo(c - r * 0.5, c - r * 0.8, c - r * 1.2, c - r * 0.3, c - r * 0.9, c + r * 0.3);
      g.bezierCurveTo(c - r * 0.6, c + r * 0.7, c - r * 0.2, c + r * 0.3, c, c);
      g.bezierCurveTo(c + r * 0.5, c - r * 0.8, c + r * 1.2, c - r * 0.3, c + r * 0.9, c + r * 0.3);
      g.bezierCurveTo(c + r * 0.6, c + r * 0.7, c + r * 0.2, c + r * 0.3, c, c);
      g.strokeStyle = '#c4b5fd';
      g.lineWidth = S * 0.1;
      g.stroke();
      break;
    case 'hammer':
      g.save();
      g.translate(c, c);
      g.rotate(-0.6);
      line(g, 0, -r * 0.4, 0, r, '#7c4a1e', S * 0.12);
      roundRect(g, -r * 0.6, -r * 0.8, r * 1.2, r * 0.5, r * 0.1, '#94a3b8', '#334155', S * 0.04);
      g.restore();
      break;
    case 'spark':
      glow(g, c, c, r * 1.1, 0xc084fc, 0.6);
      poly(g, [c, c - r, c + r * 0.25, c - r * 0.25, c + r, c, c + r * 0.25, c + r * 0.25, c, c + r, c - r * 0.25, c + r * 0.25, c - r, c, c - r * 0.25, c - r * 0.25], '#f5d0fe', '#86198f', S * 0.03);
      break;
    case 'target':
      circle(g, c, c, r, 'rgba(0,0,0,0)', '#fca5a5', S * 0.08);
      circle(g, c, c, r * 0.55, 'rgba(0,0,0,0)', '#fca5a5', S * 0.08);
      circle(g, c, c, r * 0.15, '#fca5a5');
      break;
    case 'trophy':
      poly(g, [c - r * 0.7, c - r * 0.8, c + r * 0.7, c - r * 0.8, c + r * 0.5, c, c - r * 0.5, c], vGrad(g, c - r, c, [[0, '#fff3b0'], [1, '#d4a017']]), '#7a5a0a', S * 0.04);
      roundRect(g, c - r * 0.12, c, r * 0.24, r * 0.5, 1, '#d4a017');
      roundRect(g, c - r * 0.5, c + r * 0.5, r, r * 0.3, r * 0.08, '#a16207');
      break;
    case 'xp':
      poly(g, [c, c - r, c + r * 0.85, c - r * 0.3, c + r * 0.55, c + r * 0.8, c - r * 0.55, c + r * 0.8, c - r * 0.85, c - r * 0.3], vGrad(g, c - r, c + r, [[0, '#a5f3fc'], [1, '#0e7490']]), '#164e63', S * 0.05);
      break;
  }
}

// ======================================================================= CASTLE
export function drawCastle(g: Ctx, W: number, H: number, theme: MapTheme): void {
  const roof = theme === 'snow' ? 0x3b82f6 : theme === 'volcano' || theme === 'dragon' ? 0x7f1d1d : theme === 'forest' ? 0x166534 : 0x1d4ed8;
  const stone = theme === 'volcano' || theme === 'dragon' ? 0x8a817c : 0xc9c2b4;
  const cx = W / 2;
  const by = H - 14;
  ellipse(g, cx, by + 4, W * 0.46, 14, 'rgba(0,0,0,0.35)');
  const stoneG = (x0: number, x1: number) => hGrad(g, x0, x1, [[0, rgba(shade(stone, -0.25))], [0.4, rgba(shade(stone, 0.15))], [1, rgba(shade(stone, -0.4))]]);
  // back wall
  roundRect(g, cx - 70, by - 70, 140, 70, 3, stoneG(cx - 70, cx + 70), rgba(shade(stone, -0.6)), 2);
  for (let x = cx - 70; x < cx + 66; x += 14) roundRect(g, x, by - 80, 9, 11, 1, rgba(shade(stone, 0.05)), rgba(shade(stone, -0.6)), 1.2);
  for (let y = by - 60; y < by; y += 10) line(g, cx - 68, y, cx + 68, y, rgba(shade(stone, -0.5), 0.4), 1);
  // keep
  roundRect(g, cx - 32, by - 118, 64, 118, 3, stoneG(cx - 32, cx + 32), rgba(shade(stone, -0.6)), 2);
  for (let x = cx - 32; x < cx + 28; x += 12) roundRect(g, x, by - 128, 8, 12, 1, rgba(shade(stone, 0.05)), rgba(shade(stone, -0.6)), 1.2);
  for (let y = by - 108; y < by; y += 10) line(g, cx - 30, y, cx + 30, y, rgba(shade(stone, -0.5), 0.35), 1);
  // keep windows
  for (const [x, y] of [[cx - 14, by - 98], [cx + 6, by - 98], [cx - 4, by - 76]]) {
    glow(g, x + 4, y + 7, 10, 0xffd27a, 0.5);
    roundRect(g, x, y, 8, 14, 4, '#ffd27a', '#3b2a1a', 1.2);
  }
  // side towers
  for (const side of [-1, 1]) {
    const tx = cx + side * 66;
    roundRect(g, tx - 18, by - 96, 36, 96, 3, stoneG(tx - 18, tx + 18), rgba(shade(stone, -0.6)), 2);
    for (let y = by - 86; y < by; y += 10) line(g, tx - 16, y, tx + 16, y, rgba(shade(stone, -0.5), 0.35), 1);
    poly(g, [tx - 23, by - 96, tx, by - 140, tx + 23, by - 96], vGrad(g, by - 140, by - 96, [[0, rgba(shade(roof, 0.35))], [1, rgba(shade(roof, -0.35))]]), rgba(shade(roof, -0.6)), 1.5);
    line(g, tx, by - 140, tx, by - 156, '#3b2a1a', 1.5);
    poly(g, [tx, by - 156, tx + side * 14, by - 152, tx, by - 147], '#facc15', '#a16207', 1);
    roundRect(g, tx - 4, by - 72, 8, 13, 4, '#ffd27a', '#3b2a1a', 1.2);
  }
  // keep roof
  poly(g, [cx - 38, by - 128, cx, by - 168, cx + 38, by - 128], vGrad(g, by - 168, by - 128, [[0, rgba(shade(roof, 0.35))], [1, rgba(shade(roof, -0.35))]]), rgba(shade(roof, -0.6)), 1.5);
  line(g, cx, by - 168, cx, by - 188, '#3b2a1a', 2);
  poly(g, [cx, by - 188, cx - 22, by - 182, cx, by - 175], '#dc2626', '#7f1d1d', 1);
  // gate
  g.beginPath();
  g.moveTo(cx - 18, by);
  g.lineTo(cx - 18, by - 30);
  g.arc(cx, by - 30, 18, Math.PI, 0);
  g.lineTo(cx + 18, by);
  g.closePath();
  g.fillStyle = '#2b1a0e';
  g.fill();
  g.strokeStyle = rgba(shade(stone, -0.6));
  g.lineWidth = 3;
  g.stroke();
  for (let x = cx - 14; x <= cx + 14; x += 7) line(g, x, by - 44, x, by, 'rgba(120,90,50,0.8)', 1.5);
  for (let y = by - 36; y < by; y += 9) line(g, cx - 17, y, cx + 17, y, 'rgba(120,90,50,0.8)', 1.5);
}

// ======================================================================= MAIN ENTRY
export const DECOR_SIZE: Record<DecorKind, [number, number]> = {
  tree: [48, 64], pine: [42, 64], snowpine: [42, 64], deadtree: [40, 58], rock: [24, 20], boulder: [40, 34],
  crystal: [40, 44], icecrystal: [40, 44], obsidian: [32, 40], lavarock: [32, 28], bush: [32, 26], flower: [20, 16],
  grass: [22, 16], mushroom: [20, 18], bones: [22, 14],
};

export function decorKey(kind: DecorKind, theme: MapTheme, variant: number): string {
  return `decor_${kind}_${theme}_${variant}`;
}

export function ensureDecorTextures(scene: Phaser.Scene, theme: MapTheme): void {
  for (const kind of Object.keys(DECOR_SIZE) as DecorKind[]) {
    for (let v = 0; v < 3; v++) {
      const [w, h] = DECOR_SIZE[kind];
      canvasTexture(scene, decorKey(kind, theme, v), w, h, (g) => drawDecor(g, kind, theme, w, h, v));
    }
  }
  canvasTexture(scene, `castle_${theme}`, 200, 210, (g) => drawCastle(g, 200, 210, theme));
}

export function enemyTexSize(id: EnemyId): number {
  return Math.ceil(ENEMIES[id].size * 3.6);
}

export function generateTextures(scene: Phaser.Scene): void {
  // towers
  for (const id of TOWER_ORDER) {
    for (let lvl = 0; lvl < 4; lvl++) {
      canvasTexture(scene, `tower_${id}_${lvl}`, TOWER_TEX_W, TOWER_TEX_H, (g) => drawTowerBody(g, id, lvl));
    }
    canvasTexture(scene, `weapon_${id}`, 64, 64, (g) => drawWeapon(g, id));
    // shop icon: body + weapon composed
    canvasTexture(scene, `icon_tower_${id}`, 72, 100, (g) => {
      drawTowerBody(g, id, 1);
      g.save();
      g.translate(TOWER_TEX_W / 2 - 32, TOWER_ANCHOR_Y - towerWeaponOffset(1) - 32);
      drawWeapon(g, id);
      g.restore();
    });
  }

  // enemies (2 walk frames + white silhouette for hit flash)
  for (const id of ENEMY_ORDER) {
    const S = enemyTexSize(id);
    for (let f = 0; f < 2; f++) canvasTexture(scene, `enemy_${id}_${f}`, S, S, (g) => drawEnemy(g, id, f, S, S));
  }

  // projectiles
  canvasTexture(scene, 'proj_arrow', 26, 8, (g) => {
    line(g, 2, 4, 20, 4, '#8b5a2b', 2);
    poly(g, [19, 1, 26, 4, 19, 7], '#d1d5db', '#4b5563', 0.6);
    poly(g, [0, 1, 6, 4, 0, 7], '#f8fafc');
  });
  canvasTexture(scene, 'proj_cannonball', 16, 16, (g) => {
    circle(g, 8, 8, 6.5, rGrad(g, 6, 6, 1, 7, [[0, '#9ca3af'], [1, '#111827']]), '#000', 1);
  });
  canvasTexture(scene, 'proj_cluster', 12, 12, (g) => {
    circle(g, 6, 6, 4.5, rGrad(g, 5, 5, 1, 5, [[0, '#a8a29e'], [1, '#1c1917']]), '#000', 1);
    circle(g, 8, 3, 1.5, '#fbbf24');
  });
  canvasTexture(scene, 'proj_orb', 28, 28, (g) => {
    glow(g, 14, 14, 14, 0xc084fc, 0.9);
    circle(g, 14, 14, 5, '#fdf4ff');
  });
  canvasTexture(scene, 'proj_ice', 24, 12, (g) => {
    glow(g, 12, 6, 8, 0x7dd3fc, 0.6);
    poly(g, [2, 6, 10, 1, 23, 6, 10, 11], vGrad(g, 1, 11, [[0, '#ffffff'], [1, '#38bdf8']]), '#0369a1', 0.8);
  });
  canvasTexture(scene, 'proj_poison', 20, 20, (g) => {
    glow(g, 10, 10, 10, 0x9bf04a, 0.6);
    circle(g, 10, 10, 5, rGrad(g, 8, 8, 1, 6, [[0, '#ecfccb'], [1, '#4d7c0f']]));
  });
  canvasTexture(scene, 'proj_bullet', 30, 6, (g) => {
    line(g, 0, 3, 24, 3, 'rgba(255,230,150,0.35)', 3);
    line(g, 18, 3, 29, 3, '#fff7cc', 2.5);
  });
  canvasTexture(scene, 'proj_fireball', 30, 30, (g) => {
    glow(g, 15, 15, 15, 0xff6b1a, 0.9);
    circle(g, 15, 15, 6, rGrad(g, 13, 13, 1, 7, [[0, '#fffbe0'], [0.5, '#ffb02e'], [1, '#e8430e']]));
  });
  canvasTexture(scene, 'meteor', 64, 64, (g) => {
    glow(g, 32, 32, 32, 0xff6b1a, 0.8);
    circle(g, 32, 32, 15, rGrad(g, 28, 28, 2, 16, [[0, '#ffd27a'], [0.5, '#8b4513'], [1, '#2b1508']]), '#1a0c04', 1.5);
    circle(g, 27, 30, 3, 'rgba(0,0,0,0.35)');
    circle(g, 36, 37, 2.5, 'rgba(0,0,0,0.35)');
  });

  // particles
  canvasTexture(scene, 'p_soft', 32, 32, (g) => glow(g, 16, 16, 16, 0xffffff, 1));
  canvasTexture(scene, 'p_spark', 8, 8, (g) => circle(g, 4, 4, 3, '#ffffff'));
  canvasTexture(scene, 'p_smoke', 48, 48, (g) => {
    circle(g, 24, 24, 22, rGrad(g, 24, 24, 0, 22, [[0, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']]));
  });
  canvasTexture(scene, 'p_flake', 12, 12, (g) => {
    for (let i = 0; i < 3; i++) {
      g.save();
      g.translate(6, 6);
      g.rotate((i * Math.PI) / 3);
      line(g, 0, -5, 0, 5, '#ffffff', 1.3);
      g.restore();
    }
  });
  canvasTexture(scene, 'p_star', 16, 16, (g) => {
    poly(g, [8, 0, 10, 6, 16, 8, 10, 10, 8, 16, 6, 10, 0, 8, 6, 6], '#ffffff');
  });
  canvasTexture(scene, 'p_shard', 10, 6, (g) => poly(g, [0, 3, 5, 0, 10, 3, 5, 6], '#ffffff'));
  canvasTexture(scene, 'p_ring', 64, 64, (g) => circle(g, 32, 32, 29, 'rgba(0,0,0,0)', '#ffffff', 4));
  canvasTexture(scene, 'p_leaf', 10, 8, (g) => ellipse(g, 5, 4, 4.5, 2.5, '#ffffff'));
  canvasTexture(scene, 'p_debris', 8, 8, (g) => poly(g, [0, 2, 5, 0, 8, 5, 3, 8], '#ffffff'));
  canvasTexture(scene, 'coin', 18, 18, (g) => drawIcon(g, 'coin', 18));
  canvasTexture(scene, 'shadow', 64, 24, (g) => ellipse(g, 32, 12, 30, 10, rGrad(g, 32, 12, 0, 30, [[0, 'rgba(0,0,0,0.45)'], [1, 'rgba(0,0,0,0)']])));
  canvasTexture(scene, 'range', 256, 256, (g) => {
    circle(g, 128, 128, 126, rGrad(g, 128, 128, 60, 127, [[0, 'rgba(255,255,255,0.04)'], [0.92, 'rgba(255,255,255,0.14)'], [1, 'rgba(255,255,255,0.0)']]));
    circle(g, 128, 128, 125, 'rgba(0,0,0,0)', 'rgba(255,255,255,0.7)', 2.5);
  });
  canvasTexture(scene, 'cell', 40, 40, (g) => roundRect(g, 2, 2, 36, 36, 6, 'rgba(255,255,255,0.18)', 'rgba(255,255,255,0.55)', 1.5));
  canvasTexture(scene, 'soldier', 28, 34, (g) => {
    drawHumanoid(g, 14, 18, 9, 0, { skin: 0xf1c27d, cloth: 0x1d4ed8, cloth2: 0xfacc15, head: 'helmet', weapon: 'sword', shield: true });
  });
  canvasTexture(scene, 'soldier_1', 28, 34, (g) => {
    drawHumanoid(g, 14, 18, 9, 1, { skin: 0xf1c27d, cloth: 0x1d4ed8, cloth2: 0xfacc15, head: 'helmet', weapon: 'sword', shield: true });
  });
  canvasTexture(scene, 'vignette', 640, 360, (g) => {
    const gr = g.createRadialGradient(320, 180, 120, 320, 180, 380);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 640, 360);
  });
  canvasTexture(scene, 'flag', 30, 22, (g) => {
    line(g, 2, 0, 2, 22, '#3b2a1a', 2);
    poly(g, [3, 1, 28, 6, 3, 12], '#dc2626', '#7f1d1d', 1);
  });

  // UI icons at two sizes
  const icons: IconKey[] = ['coin', 'heart', 'skull', 'wave', 'lock', 'star', 'star_empty', 'pause', 'play', 'speed', 'gear', 'meteor', 'heal', 'freeze',
    'reinforce', 'sword', 'tower', 'shield', 'cross', 'crown', 'infinity', 'hammer', 'spark', 'target', 'trophy', 'close', 'xp'];
  for (const k of icons) canvasTexture(scene, `ic_${k}`, 64, 64, (g) => drawIcon(g, k, 64));
}
