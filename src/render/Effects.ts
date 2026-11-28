import Phaser from 'phaser';
import type { Enemy } from '../core/entities';
import { GameManager } from '../game/GameManager';
import { FONT } from '../ui/widgets';
import { DEPTH } from './views';

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;

/** All transient visual effects: particles, floating text, beams, explosions. */
export class Effects {
  private sparks: Emitter;
  private smoke: Emitter;
  private embers: Emitter;
  private shards: Emitter;
  private bubbles: Emitter;
  private debris: Emitter;
  private stars: Emitter;
  private glowBurst: Emitter;
  private trail: Emitter;
  private texts: Phaser.GameObjects.Text[] = [];
  private activeTexts = 0;
  private beams: Phaser.GameObjects.Graphics[] = [];
  /** particle budget so huge fights stay readable and fast */
  private budget = 0;
  private budgetTime = 0;

  private allow(cost: number): boolean {
    const now = this.scene.time.now;
    if (now - this.budgetTime > 100) {
      this.budgetTime = now;
      this.budget = 0;
    }
    if (this.budget > 140) return false;
    this.budget += cost;
    return true;
  }

  constructor(private scene: Phaser.Scene) {
    const mk = (tex: string, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, depth = DEPTH.effects) => {
      const e = scene.add.particles(0, 0, tex, { emitting: false, ...cfg });
      e.setDepth(depth);
      return e;
    };
    this.sparks = mk('p_spark', {
      speed: { min: 60, max: 220 }, lifespan: { min: 200, max: 450 }, scale: { start: 0.9, end: 0 },
      blendMode: 'ADD', gravityY: 200,
    });
    this.smoke = mk('p_smoke', {
      speed: { min: 10, max: 50 }, lifespan: { min: 500, max: 900 }, scale: { start: 0.5, end: 1.4 },
      alpha: { start: 0.45, end: 0 }, tint: 0x6b6b6b,
    });
    this.embers = mk('p_soft', {
      speed: { min: 30, max: 140 }, lifespan: { min: 300, max: 700 }, scale: { start: 0.45, end: 0 },
      tint: [0xffd27a, 0xff8a3d, 0xff4d1a], blendMode: 'ADD', gravityY: -60,
    });
    this.shards = mk('p_shard', {
      speed: { min: 60, max: 180 }, lifespan: { min: 300, max: 600 }, scale: { start: 1.1, end: 0.2 },
      rotate: { min: 0, max: 360 }, tint: [0xe0f7ff, 0x7dd3fc, 0xffffff], gravityY: 150,
    });
    this.bubbles = mk('p_soft', {
      speed: { min: 15, max: 60 }, lifespan: { min: 400, max: 900 }, scale: { start: 0.35, end: 0 },
      tint: [0x9bf04a, 0x5fd32a, 0xd9ff7a], gravityY: -50, blendMode: 'ADD',
    });
    this.debris = mk('p_debris', {
      speed: { min: 80, max: 240 }, lifespan: { min: 400, max: 800 }, scale: { start: 1, end: 0.4 },
      rotate: { min: 0, max: 360 }, gravityY: 500, tint: [0x5a4a3a, 0x7a6a5a, 0x3a2e24],
    });
    this.stars = mk('p_star', {
      speed: { min: 40, max: 160 }, lifespan: { min: 400, max: 900 }, scale: { start: 0.8, end: 0 },
      rotate: { min: 0, max: 360 }, blendMode: 'ADD',
    });
    this.glowBurst = mk('p_soft', {
      speed: { min: 0, max: 40 }, lifespan: 260, scale: { start: 1.2, end: 3 }, alpha: { start: 0.8, end: 0 }, blendMode: 'ADD',
    });
    this.trail = mk('p_soft', {
      speed: { min: 0, max: 15 }, lifespan: { min: 180, max: 320 }, scale: { start: 0.35, end: 0 }, blendMode: 'ADD',
    }, DEPTH.projectile - 1);
  }

  private shake(intensity: number, duration = 200): void {
    if (!GameManager.settings.screenShake) return;
    this.scene.cameras.main.shake(duration, intensity);
  }

  // ------------------------------------------------------------------ floating text
  floatText(x: number, y: number, str: string, color = '#ffffff', size = 16, rise = 34, duration = 750): void {
    if (this.activeTexts > 45) return;
    let t = this.texts.pop();
    if (!t) {
      t = this.scene.add.text(0, 0, '', { fontFamily: FONT, fontStyle: 'bold', stroke: '#140c1c' });
      t.setOrigin(0.5);
    }
    this.activeTexts++;
    t.setText(str).setPosition(x, y).setAlpha(1).setScale(0.6).setVisible(true).setDepth(DEPTH.overlay);
    t.setFontSize(size).setColor(color).setStroke('#140c1c', Math.max(3, size / 4));
    this.scene.tweens.add({ targets: t, scale: 1, duration: 120, ease: 'Back.easeOut' });
    this.scene.tweens.add({
      targets: t,
      y: y - rise,
      alpha: 0,
      delay: duration * 0.35,
      duration: duration * 0.65,
      ease: 'Quad.easeIn',
      onComplete: () => {
        t!.setVisible(false);
        this.texts.push(t!);
        this.activeTexts--;
      },
    });
  }

  damageNumber(e: Enemy, dmg: number, crit: boolean): void {
    if (!GameManager.settings.damageNumbers) return;
    if (!crit && dmg < 6 && Math.random() < 0.7) return;
    const lift = e.flying ? 34 : 0;
    this.floatText(e.x + Phaser.Math.Between(-8, 8), e.y - lift - e.def.size - 6, crit ? `${Math.round(dmg)}!` : `${Math.round(dmg)}`, crit ? '#ffe14d' : '#ffffff', crit ? 20 : 13, 26, crit ? 900 : 600);
  }

  // ------------------------------------------------------------------ hits & deaths
  hit(x: number, y: number, kind: string): void {
    if (!this.allow(5)) return;
    switch (kind) {
      case 'arrow':
      case 'bullet':
        this.sparks.setParticleTint(0xfff3c4);
        this.sparks.explode(kind === 'bullet' ? 8 : 3, x, y);
        break;
      case 'orb':
        this.stars.setParticleTint(0xd8b4fe);
        this.stars.explode(5, x, y);
        this.glowBurst.setParticleTint(0xb57bff);
        this.glowBurst.explode(1, x, y);
        break;
      case 'ice':
        this.shards.explode(6, x, y);
        break;
      case 'poison':
        this.bubbles.explode(8, x, y);
        break;
    }
  }

  death(e: Enemy): void {
    const cheap = !e.boss && !this.allow(12);
    const lift = e.flying ? 34 : 0;
    const x = e.x;
    const y = e.y - lift;
    // corpse that tips over and fades
    const corpse = this.scene.add.image(x, y, `enemy_${e.id}_0`).setOrigin(0.5, 0.62).setDepth(DEPTH.unitBase + e.y - 1);
    corpse.setTintFill(0xffffff);
    this.scene.time.delayedCall(60, () => corpse.clearTint().setTint(0x886666));
    this.scene.tweens.add({
      targets: corpse,
      angle: Phaser.Math.Between(0, 1) ? 90 : -90,
      alpha: 0,
      y: e.flying ? e.y : y + 4,
      scaleY: 0.7,
      duration: e.boss ? 1400 : 500,
      ease: 'Quad.easeIn',
      onComplete: () => corpse.destroy(),
    });
    if (cheap) return;
    this.smoke.explode(e.boss ? 20 : 3, x, y);
    this.sparks.setParticleTint(e.def.color);
    this.sparks.explode(e.boss ? 40 : 6, x, y);
    if (e.id === 'skeleton' || e.id === 'lichKing') {
      this.debris.setParticleTint(0xe8e2cf);
      this.debris.explode(8, x, y);
    }
    if (e.boss) {
      this.explosion(x, y, 140, 'boss');
      this.stars.setParticleTint(0xffd66b);
      this.stars.explode(40, x, y);
    }
  }

  coinFly(x: number, y: number, amount: number, toX: number, toY: number, onArrive: () => void): void {
    this.floatText(x, y - 18, `+${amount}`, '#ffd66b', 14, 22, 700);
    const n = Math.min(4, 1 + Math.floor(amount / 15));
    for (let i = 0; i < n; i++) {
      const c = this.scene.add.image(x, y, 'coin').setDepth(DEPTH.hud + 5).setScale(0.9);
      const midX = x + Phaser.Math.Between(-30, 30);
      const midY = y - Phaser.Math.Between(30, 60);
      this.scene.tweens.add({
        targets: c,
        x: midX,
        y: midY,
        duration: 220,
        delay: i * 50,
        ease: 'Quad.easeOut',
        onComplete: () => {
          this.scene.tweens.add({
            targets: c,
            x: toX,
            y: toY,
            scale: 0.6,
            duration: 420,
            ease: 'Quad.easeIn',
            onComplete: () => {
              c.destroy();
              if (i === 0) onArrive();
            },
          });
        },
      });
    }
  }

  // ------------------------------------------------------------------ explosions & beams
  explosion(x: number, y: number, radius: number, kind: string): void {
    const big = kind === 'meteor' || kind === 'boss' || kind === 'stomp';
    if (!big && !this.allow(25)) return;
    const ring = this.scene.add.image(x, y, 'p_ring').setDepth(DEPTH.effects).setBlendMode(Phaser.BlendModes.ADD);
    const colors: Record<string, number> = {
      cannonball: 0xffb347, cluster: 0xffc870, ice: 0x9be7ff, fireball: 0xff6b2c, meteor: 0xff7a1a, boss: 0xffe08a, stomp: 0xc8a070,
    };
    const col = colors[kind] ?? 0xffffff;
    ring.setTint(col).setScale(0.1).setAlpha(0.9);
    this.scene.tweens.add({ targets: ring, scale: (radius * 2) / 58, alpha: 0, duration: 380, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    this.glowBurst.setParticleTint(col);
    this.glowBurst.explode(kind === 'meteor' || kind === 'boss' ? 4 : 2, x, y);
    if (kind === 'ice') {
      this.shards.explode(16, x, y);
      return;
    }
    if (kind === 'fireball') {
      this.embers.explode(18, x, y);
      return;
    }
    if (kind === 'stomp') {
      this.debris.explode(20, x, y);
      this.smoke.explode(10, x, y);
      this.shake(0.012, 350);
      return;
    }
    this.embers.explode(kind === 'cluster' ? 5 : big ? 50 : 12, x, y);
    this.smoke.explode(kind === 'cluster' ? 2 : kind === 'meteor' ? 16 : 4, x, y);
    this.debris.setParticleTint(0x5a4a3a);
    this.debris.explode(kind === 'meteor' ? 24 : 4, x, y);
    // scorch decal
    const scorch = this.scene.add.image(x, y, 'p_soft').setTint(0x000000).setAlpha(0.35).setScale(radius / 22).setDepth(DEPTH.decal);
    this.scene.tweens.add({ targets: scorch, alpha: 0, delay: 1500, duration: 2000, onComplete: () => scorch.destroy() });
    if (kind === 'meteor' || kind === 'boss') this.shake(0.018, 420);
    else if (kind === 'cannonball') this.shake(0.003, 90);
  }

  beam(points: { x: number; y: number }[], kind: 'lightning' | 'arcane'): void {
    let g = this.beams.pop();
    if (!g) g = this.scene.add.graphics();
    g.clear().setVisible(true).setAlpha(1).setDepth(DEPTH.effects + 1).setBlendMode(Phaser.BlendModes.ADD);
    const outer = kind === 'lightning' ? 0x7dd3fc : 0xc084fc;
    const inner = kind === 'lightning' ? 0xffffff : 0xf5d0fe;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const segs = Math.max(3, Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / 14));
      const pts: { x: number; y: number }[] = [a];
      for (let k = 1; k < segs; k++) {
        const t = k / segs;
        pts.push({ x: a.x + (b.x - a.x) * t + Phaser.Math.Between(-7, 7), y: a.y + (b.y - a.y) * t + Phaser.Math.Between(-7, 7) });
      }
      pts.push(b);
      for (const [w, c, al] of [[7, outer, 0.35], [3, outer, 0.9], [1.4, inner, 1]] as const) {
        g.lineStyle(w, c, al);
        g.beginPath();
        g.moveTo(pts[0].x, pts[0].y);
        for (const p of pts) g.lineTo(p.x, p.y);
        g.strokePath();
      }
      this.sparks.setParticleTint(outer);
      this.sparks.explode(3, b.x, b.y);
    }
    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      duration: 180,
      onComplete: () => {
        g!.setVisible(false);
        this.beams.push(g!);
      },
    });
  }

  trailAt(x: number, y: number, color: number): void {
    if (!this.allow(1)) return;
    this.trail.setParticleTint(color);
    this.trail.emitParticleAt(x, y, 1);
  }

  muzzle(x: number, y: number, color: number): void {
    this.glowBurst.setParticleTint(color);
    this.glowBurst.explode(1, x, y);
  }

  // ------------------------------------------------------------------ abilities
  meteorFall(x: number, y: number, delay: number): void {
    const shadow = this.scene.add.image(x, y, 'p_soft').setTint(0x000000).setAlpha(0.1).setScale(1).setDepth(DEPTH.decal + 2);
    const target = this.scene.add.image(x, y, 'p_ring').setTint(0xff6a1a).setAlpha(0.8).setScale(105 / 29).setDepth(DEPTH.decal + 3);
    this.scene.tweens.add({ targets: target, alpha: 0.2, duration: 200, yoyo: true, repeat: -1 });
    this.scene.tweens.add({ targets: shadow, alpha: 0.5, scale: 5, duration: delay * 1000 });
    const m = this.scene.add.image(x + 260, y - 420, 'meteor').setDepth(DEPTH.effects + 2).setScale(1.4);
    const trailTimer = this.scene.time.addEvent({
      delay: 16,
      loop: true,
      callback: () => {
        this.embers.explode(3, m.x, m.y);
        this.smoke.explode(1, m.x + 10, m.y - 10);
      },
    });
    this.scene.tweens.add({
      targets: m,
      x,
      y,
      angle: 200,
      duration: delay * 1000,
      ease: 'Quad.easeIn',
      onComplete: () => {
        trailTimer.remove();
        m.destroy();
        shadow.destroy();
        target.destroy();
        const flash = this.scene.add.rectangle(640, 360, 1280, 720, 0xffd8a0, 0.35).setDepth(DEPTH.overlay);
        this.scene.tweens.add({ targets: flash, alpha: 0, duration: 300, onComplete: () => flash.destroy() });
      },
    });
  }

  heal(x: number, y: number): void {
    this.stars.setParticleTint(0x7dffa8);
    for (let i = 0; i < 4; i++) this.scene.time.delayedCall(i * 120, () => this.stars.explode(10, x + Phaser.Math.Between(-60, 60), y + Phaser.Math.Between(-60, 20)));
    const ring = this.scene.add.image(x, y, 'p_ring').setTint(0x5eea8a).setDepth(DEPTH.effects).setBlendMode(Phaser.BlendModes.ADD).setScale(0.5);
    this.scene.tweens.add({ targets: ring, scale: 5, alpha: 0, duration: 900, onComplete: () => ring.destroy() });
    for (let i = 0; i < 6; i++) {
      const c = this.scene.add.image(x + Phaser.Math.Between(-60, 60), y + Phaser.Math.Between(-30, 30), 'ic_heal').setScale(0.35).setDepth(DEPTH.effects);
      this.scene.tweens.add({ targets: c, y: c.y - 80, alpha: 0, duration: 1100, delay: i * 90, onComplete: () => c.destroy() });
    }
  }

  freezeAll(enemies: readonly Enemy[]): void {
    const flash = this.scene.add.rectangle(640, 360, 1280, 720, 0xbfeaff, 0.45).setDepth(DEPTH.overlay).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({ targets: flash, alpha: 0, duration: 700, onComplete: () => flash.destroy() });
    for (const e of enemies) this.shards.explode(5, e.x, e.y - (e.flying ? 34 : 0));
  }

  dust(x: number, y: number): void {
    this.smoke.setParticleTint(0xc8b090);
    this.smoke.explode(6, x, y);
    this.smoke.setParticleTint(0x6b6b6b);
  }

  // ------------------------------------------------------------------ enemy / boss specials
  healPulse(x: number, y: number, targets: Enemy[]): void {
    const ring = this.scene.add.image(x, y, 'p_ring').setTint(0xd946ef).setDepth(DEPTH.effects).setScale(0.3).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({ targets: ring, scale: 100 / 29, alpha: 0, duration: 500, onComplete: () => ring.destroy() });
    this.stars.setParticleTint(0x86efac);
    for (const t of targets) this.stars.explode(3, t.x, t.y - 10);
  }

  plague(x: number, y: number): void {
    this.bubbles.explode(24, x, y);
  }

  stomp(x: number, y: number): void {
    this.explosion(x, y, 150, 'stomp');
  }

  breath(fromX: number, fromY: number, toX: number, toY: number): void {
    const steps = 18;
    for (let i = 0; i < steps; i++) {
      this.scene.time.delayedCall(i * 30, () => {
        const t = i / steps;
        const x = fromX + (toX - fromX) * t + Phaser.Math.Between(-10, 10);
        const y = fromY + (toY - fromY) * t + Phaser.Math.Between(-10, 10);
        this.embers.explode(6, x, y);
      });
    }
    this.scene.time.delayedCall(steps * 30, () => this.explosion(toX, toY, 50, 'fireball'));
    this.shake(0.008, 500);
  }

  summon(x: number, y: number): void {
    for (let i = 0; i < 3; i++) {
      const ring = this.scene.add.image(x, y, 'p_ring').setTint(0x7c3aed).setDepth(DEPTH.decal + 2).setScale(0.2).setAlpha(0.9);
      this.scene.tweens.add({ targets: ring, scale: 2.5, alpha: 0, duration: 700, delay: i * 150, onComplete: () => ring.destroy() });
    }
    this.stars.setParticleTint(0xa78bfa);
    this.stars.explode(20, x, y);
  }

  enrage(x: number, y: number): void {
    const flash = this.scene.add.rectangle(640, 360, 1280, 720, 0xff2020, 0.25).setDepth(DEPTH.overlay);
    this.scene.tweens.add({ targets: flash, alpha: 0, duration: 800, onComplete: () => flash.destroy() });
    this.embers.explode(60, x, y);
    this.shake(0.015, 600);
  }

  castleHit(x: number, y: number): void {
    this.debris.explode(10, x, y);
    this.smoke.explode(5, x, y);
    this.shake(0.006, 160);
  }

  upgradeSparkle(x: number, y: number): void {
    this.stars.setParticleTint(0xffe08a);
    this.stars.explode(16, x, y);
    const ring = this.scene.add.image(x, y, 'p_ring').setTint(0xffe08a).setDepth(DEPTH.effects).setScale(0.3).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({ targets: ring, scale: 1.6, alpha: 0, duration: 450, onComplete: () => ring.destroy() });
  }

  buildDust(x: number, y: number): void {
    this.dust(x, y + 10);
    this.debris.explode(6, x, y + 10);
  }
}
