import Phaser from 'phaser';
import { artRng, circle, ellipse, glow, poly, rGrad, vGrad } from '../render/draw';
import { canvasTexture, drawCastle } from '../render/textures';

/** Animated fantasy-kingdom backdrop used by the menus. */
export function createBackdrop(scene: Phaser.Scene, dim = 0): void {
  canvasTexture(scene, 'menu_bg', 1280, 720, (g) => {
    const rnd = artRng(42);
    g.fillStyle = vGrad(g, 0, 720, [[0, '#1b1440'], [0.35, '#5b2f6b'], [0.6, '#d9735a'], [0.75, '#f7b267'], [1, '#2b2140']]);
    g.fillRect(0, 0, 1280, 720);
    for (let i = 0; i < 160; i++) circle(g, rnd() * 1280, rnd() * 300, rnd() * 1.4 + 0.3, `rgba(255,255,255,${0.3 + rnd() * 0.6})`);
    glow(g, 940, 380, 220, 0xffd27a, 0.55);
    circle(g, 940, 380, 70, rGrad(g, 940, 380, 10, 70, [[0, '#fff6d6'], [1, '#ffb347']]));
    const ridge = (base: number, amp: number, color: string, seed: number) => {
      const r = artRng(seed);
      g.beginPath();
      g.moveTo(0, 720);
      g.lineTo(0, base);
      for (let x = 0; x <= 1280; x += 40) g.lineTo(x, base - r() * amp - Math.sin(x / 180 + seed) * amp * 0.4);
      g.lineTo(1280, 720);
      g.closePath();
      g.fillStyle = color;
      g.fill();
    };
    ridge(420, 140, '#4a2f5e', 1);
    ridge(480, 90, '#3a2650', 2);
    ridge(560, 60, '#2a3a2e', 3);
    // snow caps hint
    for (let i = 0; i < 8; i++) {
      const x = 80 + i * 160 + rnd() * 40;
      poly(g, [x - 30, 330 + rnd() * 30, x, 290 + rnd() * 20, x + 30, 330 + rnd() * 30], 'rgba(255,240,240,0.18)');
    }
    // foreground hills
    g.beginPath();
    g.moveTo(0, 720);
    g.lineTo(0, 600);
    g.quadraticCurveTo(320, 540, 640, 600);
    g.quadraticCurveTo(960, 650, 1280, 580);
    g.lineTo(1280, 720);
    g.closePath();
    g.fillStyle = vGrad(g, 540, 720, [[0, '#2f5a2a'], [1, '#132612']]);
    g.fill();
    // castle silhouette on the hill
    g.save();
    g.translate(830, 400);
    g.scale(1.1, 1.1);
    drawCastle(g, 200, 210, 'grass');
    g.restore();
    // pine silhouettes
    for (let i = 0; i < 26; i++) {
      const x = rnd() * 1280;
      const y = 620 + rnd() * 100;
      const h = 40 + rnd() * 50;
      poly(g, [x - h * 0.3, y, x, y - h, x + h * 0.3, y], '#0d1a0c');
    }
    ellipse(g, 640, 740, 900, 80, 'rgba(0,0,0,0.5)');
  });
  scene.add.image(640, 360, 'menu_bg');

  // drifting clouds
  for (let i = 0; i < 6; i++) {
    const c = scene.add.image(Phaser.Math.Between(0, 1280), Phaser.Math.Between(60, 300), 'p_smoke')
      .setScale(Phaser.Math.FloatBetween(3, 6), Phaser.Math.FloatBetween(1, 1.6))
      .setAlpha(0.12)
      .setTint(0xffe1f0);
    scene.tweens.add({
      targets: c,
      x: c.x + 1500,
      duration: Phaser.Math.Between(60000, 110000),
      repeat: -1,
      onRepeat: () => (c.x = -300),
    });
  }
  // fireflies
  scene.add.particles(0, 0, 'p_soft', {
    x: { min: 0, max: 1280 },
    y: { min: 480, max: 720 },
    lifespan: 4000,
    speedX: { min: -12, max: 12 },
    speedY: { min: -18, max: -4 },
    scale: { start: 0.18, end: 0.02 },
    alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * 0.9 },
    tint: [0xfff1a8, 0xffd27a, 0xb6ff9a],
    frequency: 140,
    blendMode: 'ADD',
  });
  if (dim > 0) scene.add.rectangle(640, 360, 1280, 720, 0x0a0714, dim);
}

/** Large gradient title text. */
export function titleText(scene: Phaser.Scene, x: number, y: number, str: string, size: number): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, str, {
    fontFamily: 'Georgia, "Palatino Linotype", serif',
    fontSize: `${size}px`,
    fontStyle: 'bold',
    color: '#ffd66b',
    stroke: '#3b1d05',
    strokeThickness: Math.round(size / 7),
  }).setOrigin(0.5);
  const grad = t.context.createLinearGradient(0, 0, 0, t.height);
  grad.addColorStop(0, '#fff6c9');
  grad.addColorStop(0.5, '#ffcf4a');
  grad.addColorStop(1, '#c97a12');
  t.setFill(grad);
  t.setShadow(0, size / 10, 'rgba(0,0,0,0.6)', size / 8, true, true);
  return t;
}
