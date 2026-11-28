import Phaser from 'phaser';
import type { MapDef, MapTheme } from '../core/data/maps';
import { distToSegment, type Vec } from '../core/math';
import type { Path } from '../core/Path';
import { PATH_WIDTH } from '../core/systems';
import { artRng, circle, ellipse, glow, line, poly, rGrad, rgba, shade, vGrad, type Ctx } from './draw';
import { canvasTexture } from './textures';

interface ThemePalette {
  top: number;
  bottom: number;
  patchLight: number;
  patchDark: number;
  speck: number[];
  path: number;
  pathEdge: number;
  stone: number;
  water: number;
  waterDeep: number;
  shore: number;
  lava: boolean;
}

export const THEMES: Record<MapTheme, ThemePalette> = {
  grass: {
    top: 0x6dbb46, bottom: 0x4f9a35, patchLight: 0x8fd35a, patchDark: 0x3f7f2c, speck: [0x7cc94e, 0x3d8a2c, 0x98d968, 0x5aa83c],
    path: 0xcfae78, pathEdge: 0x8a6a3d, stone: 0xb9ae98, water: 0x4fb3e8, waterDeep: 0x1f6fb2, shore: 0xd9c28a, lava: false,
  },
  forest: {
    top: 0x3a6e33, bottom: 0x24481f, patchLight: 0x4f8a3f, patchDark: 0x1a3517, speck: [0x2f5e2a, 0x467d38, 0x1f4219, 0x5b8f45],
    path: 0x9b7a50, pathEdge: 0x4a3620, stone: 0x8b8272, water: 0x2f7f86, waterDeep: 0x14474d, shore: 0x5d6b3a, lava: false,
  },
  snow: {
    top: 0xf2f7fb, bottom: 0xd3e0ea, patchLight: 0xffffff, patchDark: 0xb8cad8, speck: [0xe6eef5, 0xc9d7e3, 0xffffff, 0xaebfcf],
    path: 0xa9b6c4, pathEdge: 0x66768a, stone: 0x8e9cad, water: 0xa9def5, waterDeep: 0x5aaedb, shore: 0xffffff, lava: false,
  },
  volcano: {
    top: 0x54433c, bottom: 0x2f2522, patchLight: 0x6b5850, patchDark: 0x1f1816, speck: [0x3f322e, 0x5f4d45, 0x2a201d, 0x7a5a48],
    path: 0x6f625a, pathEdge: 0x241b18, stone: 0x857770, water: 0xff6a1a, waterDeep: 0xb3200a, shore: 0x2a1a14, lava: true,
  },
  dragon: {
    top: 0x45374c, bottom: 0x241c29, patchLight: 0x5a4864, patchDark: 0x1a131e, speck: [0x3a2e40, 0x52425c, 0x2a2030, 0x6b4a5a],
    path: 0x948697, pathEdge: 0x2f2534, stone: 0xa597a8, water: 0xff4a2a, waterDeep: 0x9c1030, shore: 0x241820, lava: true,
  },
};

function strokePath(g: Ctx, pts: Vec[], width: number, color: string): void {
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.lineWidth = width;
  g.strokeStyle = color;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.stroke();
}

function smoothRiver(g: Ctx, pts: Vec[], width: number, color: string | CanvasGradient): void {
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const my = (pts[i].y + pts[i + 1].y) / 2;
    g.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }
  const last = pts[pts.length - 1];
  g.lineTo(last.x, last.y);
  g.lineWidth = width;
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.stroke();
}

function drawMap(g: Ctx, map: MapDef, paths: Path[]): void {
  const t = THEMES[map.theme];
  const W = 1280;
  const H = 720;
  const rnd = artRng(map.seed * 3 + 1);

  // base terrain
  g.fillStyle = vGrad(g, 0, H, [[0, rgba(t.top)], [1, rgba(t.bottom)]]);
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    const light = rnd() < 0.5;
    const x = rnd() * W;
    const y = rnd() * H;
    const r = 40 + rnd() * 120;
    circle(g, x, y, r, rGrad(g, x, y, 0, r, [[0, rgba(light ? t.patchLight : t.patchDark, 0.28)], [1, rgba(light ? t.patchLight : t.patchDark, 0)]]));
  }
  // grass blades / speckles
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const c = t.speck[Math.floor(rnd() * t.speck.length)];
    if (map.theme === 'grass' || map.theme === 'forest') {
      line(g, x, y, x + (rnd() - 0.5) * 3, y - 2 - rnd() * 3, rgba(c, 0.8), 1);
    } else {
      g.fillStyle = rgba(c, 0.7);
      g.fillRect(x, y, 1.5 + rnd() * 1.5, 1.5 + rnd() * 1.5);
    }
  }

  // theme extras under everything
  if (map.theme === 'snow') {
    // distant mountain ridge along the top band
    for (let layer = 0; layer < 2; layer++) {
      g.beginPath();
      g.moveTo(0, 70 - layer * 15);
      for (let x = 0; x <= W; x += 60) g.lineTo(x + 30, 10 + rnd() * 40 - layer * 15);
      g.lineTo(W, 70);
      g.lineTo(0, 70);
      g.closePath();
      g.fillStyle = layer ? 'rgba(140,160,185,0.55)' : 'rgba(110,130,160,0.35)';
      g.fill();
    }
    for (let i = 0; i < 40; i++) {
      const x = rnd() * W;
      const y = 70 + rnd() * (H - 140);
      ellipse(g, x, y, 20 + rnd() * 30, 6 + rnd() * 6, 'rgba(255,255,255,0.45)');
    }
  }
  if (t.lava) {
    // glowing cracks
    for (let i = 0; i < 26; i++) {
      let x = rnd() * W;
      let y = rnd() * H;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (rnd() - 0.5) * 60;
        y += (rnd() - 0.5) * 40;
        g.lineTo(x, y);
      }
      g.strokeStyle = map.theme === 'dragon' ? 'rgba(255,80,60,0.55)' : 'rgba(255,120,30,0.6)';
      g.shadowColor = map.theme === 'dragon' ? '#ff3060' : '#ff7a1a';
      g.shadowBlur = 8;
      g.lineWidth = 1.5 + rnd() * 1.5;
      g.stroke();
      g.shadowBlur = 0;
    }
  }
  if (map.theme === 'forest') {
    for (let i = 0; i < 30; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      ellipse(g, x, y, 50 + rnd() * 50, 25 + rnd() * 20, 'rgba(10,25,10,0.18)');
    }
  }

  // river
  if (map.river) {
    const pts = map.river.points;
    const w = map.river.width;
    smoothRiver(g, pts, w + 18, rgba(t.shore, 0.85));
    smoothRiver(g, pts, w + 6, rgba(shade(t.water, -0.25)));
    smoothRiver(g, pts, w, rgba(t.water));
    smoothRiver(g, pts, w * 0.45, rgba(shade(t.water, t.lava ? 0.45 : 0.25), 0.6));
    if (t.lava) {
      g.shadowColor = '#ff7a1a';
      g.shadowBlur = 20;
      smoothRiver(g, pts, w * 0.25, 'rgba(255,230,150,0.55)');
      g.shadowBlur = 0;
    }
  }

  // pools / lakes
  for (const p of map.pools ?? []) {
    ellipse(g, p.x, p.y + 4, p.r + 12, p.r * 0.85 + 10, rgba(t.shore, 0.85));
    ellipse(g, p.x, p.y, p.r + 4, p.r * 0.85 + 4, rgba(shade(t.water, -0.3)));
    ellipse(g, p.x, p.y, p.r, p.r * 0.85, rGrad(g, p.x - p.r * 0.3, p.y - p.r * 0.3, 2, p.r * 1.1, [[0, rgba(shade(t.water, 0.35))], [0.6, rgba(t.water)], [1, rgba(t.waterDeep)]]));
    if (t.lava) glow(g, p.x, p.y, p.r * 1.6, 0xff5a1a, 0.35);
    else {
      for (let i = 0; i < 4; i++) ellipse(g, p.x - p.r * 0.4 + rnd() * p.r * 0.8, p.y - p.r * 0.3 + rnd() * p.r * 0.5, 8 + rnd() * 10, 1.5, 'rgba(255,255,255,0.45)');
      if (map.theme !== 'snow') for (let i = 0; i < 6; i++) {
        const a = rnd() * Math.PI * 2;
        const rx = p.x + Math.cos(a) * (p.r + 4);
        const ry = p.y + Math.sin(a) * (p.r * 0.85 + 4);
        for (let k = 0; k < 4; k++) line(g, rx + k * 2 - 3, ry, rx + k * 2 - 3 + (rnd() - 0.5) * 3, ry - 8 - rnd() * 6, '#3f6b2a', 1.4);
      }
    }
  }

  // roads: edges first, then fill so junctions merge cleanly
  const pts = paths.map((p) => p.points);
  for (const p of pts) strokePath(g, p, PATH_WIDTH + 14, rgba(t.pathEdge, 0.35));
  for (const p of pts) strokePath(g, p, PATH_WIDTH + 6, rgba(t.pathEdge));
  for (const p of pts) strokePath(g, p, PATH_WIDTH, rgba(t.path));
  for (const p of pts) strokePath(g, p, PATH_WIDTH * 0.55, rgba(shade(t.path, 0.12), 0.6));

  // cobbles & wheel ruts
  for (const path of paths) {
    for (let d = 0; d < path.length; d += 9) {
      const pos = path.positionAt(d);
      const dir = path.directionAt(d);
      for (let k = 0; k < 2; k++) {
        const off = (rnd() - 0.5) * (PATH_WIDTH - 10);
        const x = pos.x - dir.y * off + (rnd() - 0.5) * 4;
        const y = pos.y + dir.x * off + (rnd() - 0.5) * 4;
        const c = shade(t.stone, (rnd() - 0.5) * 0.3);
        ellipse(g, x, y, 2.5 + rnd() * 3, 2 + rnd() * 2, rgba(c, 0.85), rgba(shade(t.pathEdge, 0), 0.35), 0.7);
      }
      if (d % 18 < 9) {
        for (const side of [-1, 1]) {
          const x = pos.x - dir.y * side * PATH_WIDTH * 0.24;
          const y = pos.y + dir.x * side * PATH_WIDTH * 0.24;
          circle(g, x, y, 1.2, rgba(t.pathEdge, 0.25));
        }
      }
    }
  }

  // bridges over the river
  if (map.river) {
    const rp = map.river.points;
    for (const path of paths) {
      for (let d = 0; d < path.length; d += 5) {
        const pos = path.positionAt(d);
        let near = Infinity;
        for (let i = 0; i < rp.length - 1; i++) near = Math.min(near, distToSegment(pos, rp[i], rp[i + 1]));
        if (near < map.river.width / 2 + 10) {
          const dir = path.directionAt(d);
          const hw = PATH_WIDTH / 2 + 5;
          line(g, pos.x - dir.y * hw, pos.y + dir.x * hw, pos.x + dir.y * hw, pos.y - dir.x * hw, d % 10 < 5 ? '#8b5a2b' : '#a0703c', 5.5, 'butt');
          circle(g, pos.x - dir.y * (hw + 2), pos.y + dir.x * (hw + 2), 2.2, '#4a2e15');
          circle(g, pos.x + dir.y * (hw + 2), pos.y - dir.x * (hw + 2), 2.2, '#4a2e15');
        }
      }
    }
  }

  // entrance markers (stone arches) where paths begin on-screen edges
  for (const path of paths) {
    const start = path.positionAt(36);
    const dir = path.directionAt(36);
    for (const side of [-1, 1]) {
      const x = start.x - dir.y * side * (PATH_WIDTH / 2 + 10);
      const y = start.y + dir.x * side * (PATH_WIDTH / 2 + 10);
      ellipse(g, x, y + 4, 8, 3, 'rgba(0,0,0,0.3)');
      poly(g, [x - 6, y + 4, x - 5, y - 14, x + 5, y - 14, x + 6, y + 4], vGrad(g, y - 14, y + 4, [[0, '#9a948a'], [1, '#55504a']]), '#2f2b27', 1);
      circle(g, x, y - 16, 4, map.theme === 'dragon' || map.theme === 'volcano' ? '#ff6a2a' : '#ffd27a');
    }
  }
}

export function ensureMapTexture(scene: Phaser.Scene, map: MapDef, paths: Path[]): string {
  const key = `map_${map.id}`;
  canvasTexture(scene, key, 1280, 720, (g) => drawMap(g, map, paths));
  return key;
}

/** Small preview used on the level select screen. */
export function ensureMapThumb(scene: Phaser.Scene, map: MapDef, paths: Path[]): string {
  const big = ensureMapTexture(scene, map, paths);
  const key = `thumb_${map.id}`;
  if (!scene.textures.exists(key)) {
    const src = scene.textures.get(big).getSourceImage() as HTMLCanvasElement;
    canvasTexture(scene, key, 320, 180, (g) => {
      g.drawImage(src, 0, 0, 320, 180);
    });
  }
  return key;
}
