import Phaser from 'phaser';
import { ENEMIES } from '../core/data/enemies';
import { MAPS, type MapDef } from '../core/data/maps';
import { PERK_ORDER, PERKS } from '../core/data/meta';
import { Path } from '../core/Path';
import { availableStars, buyPerk, isMapUnlocked, totalStars } from '../core/save';
import { GameManager } from '../game/GameManager';
import { artRng, circle, ellipse, glow, line, poly, rGrad, rgba, vGrad } from '../render/draw';
import { THEMES, ensureMapThumb } from '../render/mapRenderer';
import { canvasTexture } from '../render/textures';
import { Button, C, fadeIn, goTo, panel, txt } from '../ui/widgets';

export class LevelSelectScene extends Phaser.Scene {
  private modal?: Phaser.GameObjects.Container;

  constructor() {
    super('LevelSelect');
  }

  create(): void {
    fadeIn(this);
    GameManager.sound.playMusic('menu');
    this.modal = undefined;
    this.drawWorld();
    this.add.image(640, 360, 'world_map');

    txt(this, 640, 40, 'THE REALM OF AURELIA', 34, '#5a3410', { origin: 0.5, title: true, stroke: '#f3e2b5', strokeThickness: 5 });
    const save = GameManager.save;

    // roads between nodes
    const g = this.add.graphics();
    for (let i = 0; i < MAPS.length - 1; i++) {
      const a = MAPS[i].node;
      const b = MAPS[i + 1].node;
      const unlocked = isMapUnlocked(save, i + 1);
      const steps = Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / 16);
      for (let k = 1; k < steps; k++) {
        const t = k / steps;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 30;
        g.fillStyle(unlocked ? 0x8a2b0e : 0x6b5a45, unlocked ? 0.95 : 0.5);
        g.fillCircle(x, y, unlocked ? 4 : 3);
      }
    }

    MAPS.forEach((m, i) => this.createNode(m, i));

    // star counter + buttons
    panel(this, 20, 640, 300, 64, { alpha: 0.9 });
    this.add.image(56, 672, 'ic_star').setScale(0.6);
    txt(this, 82, 658, `${totalStars(save)} / ${MAPS.length * 3} stars`, 18, C.gold);
    txt(this, 82, 682, `${availableStars(save)} available for upgrades`, 13, C.muted);
    new Button(this, 1070, 672, 240, 52, 'Kingdom Upgrades', () => this.openPerks(), { color: 'purple', icon: 'ic_crown' });
    new Button(this, 1210, 40, 120, 44, 'Back', () => goTo(this, 'Menu'), { color: 'dark' });
    this.input.keyboard?.on('keydown-ESC', () => (this.modal ? this.closeModal() : goTo(this, 'Menu')));
  }

  private drawWorld(): void {
    canvasTexture(this, 'world_map', 1280, 720, (g) => {
      const rnd = artRng(7);
      // sea
      g.fillStyle = vGrad(g, 0, 720, [[0, '#7fb6c9'], [1, '#4f8aa3']]);
      g.fillRect(0, 0, 1280, 720);
      for (let i = 0; i < 300; i++) {
        const x = rnd() * 1280;
        const y = rnd() * 720;
        line(g, x, y, x + 8, y, 'rgba(255,255,255,0.25)', 1);
      }
      // parchment landmass
      g.beginPath();
      const cx = 660;
      const cy = 360;
      for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.08) {
        const r = 1 + Math.sin(a * 3 + 1) * 0.08 + Math.sin(a * 7) * 0.04 + rnd() * 0.03;
        const x = cx + Math.cos(a) * 600 * r;
        const y = cy + Math.sin(a) * 320 * r;
        if (a === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
      g.fillStyle = '#ead7a8';
      g.shadowColor = 'rgba(40,30,10,0.6)';
      g.shadowBlur = 30;
      g.fill();
      g.shadowBlur = 0;
      g.strokeStyle = '#8a6a3d';
      g.lineWidth = 3;
      g.stroke();
      g.save();
      g.clip();
      // regional colours around each node
      for (const m of MAPS) {
        const t = THEMES[m.theme];
        circle(g, m.node.x, m.node.y, 230, rGrad(g, m.node.x, m.node.y, 20, 230, [[0, rgba(t.top, 0.85)], [0.6, rgba(t.bottom, 0.45)], [1, rgba(t.bottom, 0)]]));
      }
      for (let i = 0; i < 2500; i++) {
        g.fillStyle = `rgba(90,60,20,${rnd() * 0.08})`;
        g.fillRect(rnd() * 1280, rnd() * 720, 2, 2);
      }
      // little map doodles
      for (let i = 0; i < 40; i++) {
        const x = 80 + rnd() * 1120;
        const y = 80 + rnd() * 560;
        if (MAPS.some((m) => Math.hypot(m.node.x - x, m.node.y - y) < 70)) continue;
        const kind = rnd();
        if (kind < 0.45) {
          poly(g, [x - 14, y + 8, x, y - 14, x + 14, y + 8], 'rgba(110,85,55,0.55)', 'rgba(70,50,25,0.7)', 1);
          poly(g, [x - 4, y - 8, x, y - 14, x + 4, y - 8], 'rgba(255,255,255,0.7)');
        } else if (kind < 0.85) {
          poly(g, [x - 7, y + 6, x, y - 10, x + 7, y + 6], 'rgba(40,90,40,0.6)', 'rgba(20,50,20,0.7)', 1);
        } else {
          ellipse(g, x, y, 16, 8, 'rgba(70,130,170,0.45)');
        }
      }
      g.restore();
      // compass rose
      const kx = 1180;
      const ky = 600;
      circle(g, kx, ky, 46, 'rgba(234,215,168,0.9)', '#8a6a3d', 2);
      poly(g, [kx, ky - 40, kx + 8, ky, kx, ky + 40, kx - 8, ky], '#8a2b0e');
      poly(g, [kx - 40, ky, kx, ky - 8, kx + 40, ky, kx, ky + 8], '#5a3410');
      glow(g, kx, ky, 10, 0xffffff, 0.5);
      g.fillStyle = '#5a3410';
      g.font = 'bold 16px Georgia';
      g.textAlign = 'center';
      g.fillText('N', kx, ky - 50);
    });
  }

  private createNode(m: MapDef, i: number): void {
    const save = GameManager.save;
    const unlocked = isMapUnlocked(save, i);
    const prog = save.campaign[m.id];
    const { x, y } = m.node;
    const c = this.add.container(x, y);
    const g = this.add.graphics();
    const color = THEMES[m.theme].top;
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(0, 34, 70, 18);
    g.fillStyle(unlocked ? 0x3b2a1a : 0x3a3a3a, 1);
    g.fillCircle(0, 0, 36);
    g.fillStyle(unlocked ? color : 0x777777, 1);
    g.fillCircle(0, 0, 30);
    g.lineStyle(4, unlocked ? 0xe3b85c : 0x999999, 1);
    g.strokeCircle(0, 0, 34);
    c.add(g);
    if (unlocked) {
      c.add(txt(this, 0, 0, `${i + 1}`, 30, '#fff8e1', { origin: 0.5, title: true }));
      if (prog?.completed) c.add(this.add.image(24, -24, 'flag').setScale(0.9));
    } else {
      c.add(this.add.image(0, 0, 'ic_lock').setScale(0.6));
    }
    for (let s = 0; s < 3; s++) {
      c.add(this.add.image(-24 + s * 24, 46, s < (prog?.stars ?? 0) ? 'ic_star' : 'ic_star_empty').setScale(0.34));
    }
    const label = txt(this, 0, 72, m.name, 17, unlocked ? '#fff8e1' : '#cfcfcf', { origin: 0.5 });
    c.add(label);
    c.setSize(80, 80);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerover', () => this.tweens.add({ targets: c, scale: 1.1, duration: 120 }));
    c.on('pointerout', () => this.tweens.add({ targets: c, scale: 1, duration: 120 }));
    c.on('pointerup', () => {
      GameManager.sound.unlock();
      if (!unlocked) {
        GameManager.sound.play('error');
        this.toast(`Complete ${MAPS[i - 1].name} to unlock ${m.name}.`);
        return;
      }
      GameManager.sound.play('click');
      this.openMap(m);
    });
    // pulse the next map to play
    const next = MAPS.findIndex((mm, idx) => isMapUnlocked(save, idx) && !save.campaign[mm.id]?.completed);
    if (next === i) {
      const ring = this.add.circle(x, y, 40).setStrokeStyle(4, 0xffe08a, 1);
      this.tweens.add({ targets: ring, scale: 1.5, alpha: 0, duration: 1300, repeat: -1 });
    }
  }

  private toast(msg: string): void {
    const t = txt(this, 640, 600, msg, 20, C.text, { origin: 0.5, backgroundColor: 'rgba(20,14,40,0.85)', padding: { x: 16, y: 10 } });
    this.tweens.add({ targets: t, alpha: 0, delay: 1800, duration: 500, onComplete: () => t.destroy() });
  }

  private closeModal(): void {
    this.modal?.destroy();
    this.modal = undefined;
  }

  private openMap(m: MapDef): void {
    this.closeModal();
    const save = GameManager.save;
    const prog = save.campaign[m.id];
    const c = this.add.container(0, 0).setDepth(100);
    this.modal = c;
    c.add(this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.55).setInteractive().on('pointerup', () => this.closeModal()));
    c.add(panel(this, 200, 130, 880, 460));
    const thumb = ensureMapThumb(this, m, m.paths.map((p) => new Path(p)));
    c.add(this.add.image(390, 290, thumb).setDisplaySize(320, 180));
    const frame = this.add.graphics();
    frame.lineStyle(3, 0xe3b85c, 1).strokeRect(230, 200, 320, 180);
    c.add(frame);
    c.add(txt(this, 580, 160, m.name, 34, C.gold, { title: true }));
    c.add(txt(this, 580, 202, m.subtitle, 18, C.muted));
    c.add(txt(this, 580, 236, `Difficulty: ${m.difficulty}`, 18, C.text));
    for (let i = 0; i < 5; i++) c.add(this.add.image(800 + i * 26, 248, 'ic_skull').setScale(0.36).setAlpha(i < m.difficultyStars ? 1 : 0.2));
    c.add(txt(this, 580, 270, m.description, 17, C.text, { wordWrap: { width: 470 } }));
    const boss = ENEMIES[m.boss];
    c.add(txt(this, 580, 350, `Waves: ${m.waveCount}   ·   Boss: ${boss.name}`, 17, '#ffb4a8'));
    c.add(txt(this, 580, 378, `Paths: ${m.paths.length}   ·   Starting gold: ${m.startingGold}   ·   Lives: ${m.lives}`, 15, C.muted));
    const newFoes = m.enemyPool.filter((id) => !MAPS.slice(0, m.index).some((pm) => pm.enemyPool.includes(id)));
    if (newFoes.length) c.add(txt(this, 580, 404, `New foes: ${newFoes.map((id) => ENEMIES[id].name).join(', ')}`, 15, C.green, { wordWrap: { width: 470 } }));
    c.add(txt(this, 230, 400, 'Best result:', 17, C.text));
    for (let s = 0; s < 3; s++) c.add(this.add.image(370 + s * 34, 412, s < (prog?.stars ?? 0) ? 'ic_star' : 'ic_star_empty').setScale(0.5));
    c.add(txt(this, 230, 440, prog?.completed ? `Completed · best lives ${prog.bestLives}` : 'Not yet completed', 15, C.muted));
    c.add(txt(this, 230, 470, '★★★ = finish with 90%+ lives  ·  ★★ = 50%+', 13, C.muted));
    c.add(new Button(this, 770, 530, 240, 58, 'Defend!', () => {
      save.lastMap = m.id;
      GameManager.persist();
      goTo(this, 'Game', { mapId: m.id, mode: 'campaign' });
    }, { color: 'green', fontSize: 24, icon: 'ic_reinforce' }));
    c.add(new Button(this, 990, 530, 140, 52, 'Close', () => this.closeModal(), { color: 'dark' }));
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 180 });
  }

  private openPerks(): void {
    this.closeModal();
    const save = GameManager.save;
    const c = this.add.container(0, 0).setDepth(100);
    this.modal = c;
    c.add(this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.6).setInteractive());
    c.add(panel(this, 240, 110, 800, 500));
    c.add(txt(this, 640, 150, 'Kingdom Upgrades', 34, C.gold, { origin: 0.5, title: true }));
    const starsText = txt(this, 640, 190, '', 18, C.text, { origin: 0.5 });
    c.add(starsText);
    const rows: (() => void)[] = [];
    PERK_ORDER.forEach((id, i) => {
      const def = PERKS[id];
      const y = 250 + i * 80;
      c.add(panel(this, 270, y - 30, 740, 66, { fill: C.panel2, radius: 10, inner: false }));
      c.add(txt(this, 295, y - 18, def.name, 20, C.gold));
      c.add(txt(this, 295, y + 8, def.desc, 15, C.muted));
      const pips: Phaser.GameObjects.Image[] = [];
      for (let r = 0; r < def.costs.length; r++) {
        const p = this.add.image(640 + r * 30, y, 'ic_star_empty').setScale(0.42);
        pips.push(p);
        c.add(p);
      }
      const btn = new Button(this, 900, y, 180, 46, '', () => {
        if (buyPerk(save, id)) {
          GameManager.sound.play('upgrade');
          GameManager.persist();
          refresh();
        }
      }, { color: 'gold', fontSize: 17 });
      c.add(btn);
      rows.push(() => {
        const rank = save.perks[id];
        pips.forEach((p, r) => p.setTexture(r < rank ? 'ic_star' : 'ic_star_empty'));
        if (rank >= def.costs.length) {
          btn.setText('MAXED').setEnabled(false);
        } else {
          const cost = def.costs[rank];
          btn.setText(`Buy · ${cost}★`).setEnabled(availableStars(save) >= cost);
        }
      });
    });
    const refresh = () => {
      starsText.setText(`Stars available: ${availableStars(save)}   (earn up to 3 per map)`);
      rows.forEach((r) => r());
    };
    refresh();
    c.add(txt(this, 640, 566, 'Upgrades apply to Campaign and Endless modes.', 14, C.muted, { origin: 0.5 }));
    c.add(new Button(this, 940, 140, 120, 42, 'Close', () => this.closeModal(), { color: 'dark' }));
  }
}
