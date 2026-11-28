import Phaser from 'phaser';
import type { Enemy, Soldier, Tower } from '../core/entities';
import { TOWER_ANCHOR_Y, TOWER_TEX_H, towerWeaponOffset } from './textures';

export const DEPTH = {
  ground: 0,
  decal: 5,
  rangeUnder: 8,
  unitBase: 1000, // + y
  air: 3000,
  projectile: 3500,
  effects: 4000,
  overlay: 6000,
  hud: 10000,
};

const ROTATING = new Set(['archer', 'cannon', 'sniper']);

// ------------------------------------------------------------------ Enemy view
export class EnemyView {
  shadow: Phaser.GameObjects.Image;
  body: Phaser.GameObjects.Image;
  hpBg: Phaser.GameObjects.Rectangle;
  hpFg: Phaser.GameObjects.Rectangle;
  aura?: Phaser.GameObjects.Image;
  enemy!: Enemy;
  private frame = 0;
  private frameTime = 0;
  private bob = Math.random() * 10;
  private facing = 1;
  private lastX = 0;
  active = false;

  constructor(private scene: Phaser.Scene) {
    this.shadow = scene.add.image(0, 0, 'shadow');
    this.body = scene.add.image(0, 0, 'enemy_goblin_0');
    this.hpBg = scene.add.rectangle(0, 0, 30, 5, 0x1a0d0d).setStrokeStyle(1, 0x000000, 0.8);
    this.hpFg = scene.add.rectangle(0, 0, 28, 3, 0x4ade80).setOrigin(0, 0.5);
  }

  reset(e: Enemy): this {
    this.enemy = e;
    this.active = true;
    const s = e.def.size;
    this.body.setTexture(`enemy_${e.id}_0`).setVisible(true).setAlpha(1).setScale(1).setAngle(0).clearTint();
    this.body.setOrigin(0.5, 0.62);
    this.shadow.setVisible(true).setDisplaySize(s * (e.flying ? 1.6 : 2.2), s * (e.flying ? 0.5 : 0.75)).setAlpha(e.flying ? 0.5 : 1);
    const barW = Math.max(24, s * 2.2);
    this.hpBg.setSize(barW + 2, 5).setVisible(!e.boss);
    this.hpFg.setSize(barW, 3).setVisible(!e.boss);
    this.hpBg.setDisplayOrigin((barW + 2) / 2, 2.5);
    this.lastX = e.x;
    this.facing = e.path.directionAt(e.distance).x < -0.1 ? -1 : 1;
    if (e.boss) {
      if (!this.aura) this.aura = this.scene.add.image(0, 0, 'p_soft').setBlendMode(Phaser.BlendModes.ADD);
      this.aura.setVisible(true).setTint(e.def.color).setScale(s / 7).setAlpha(0.45);
    } else this.aura?.setVisible(false);
    this.sync(0, 0);
    return this;
  }

  sync(dt: number, time: number): void {
    const e = this.enemy;
    const s = e.def.size;
    const moving = !e.blockedBy && e.freezeTime <= 0;
    // walk animation
    if (moving) {
      this.frameTime += dt * (e.baseSpeed * e.speedMultiplier()) / 18;
      if (this.frameTime > 1) {
        this.frameTime = 0;
        this.frame ^= 1;
        this.body.setTexture(`enemy_${e.id}_${this.frame}`);
      }
      this.bob += dt * 10;
    } else if (e.flying) {
      this.bob += dt * 6;
    }
    const dx = e.x - this.lastX;
    if (Math.abs(dx) > 0.05) this.facing = dx < 0 ? -1 : 1;
    this.lastX = e.x;
    const lift = e.flying ? 34 + Math.sin(this.bob * 0.5) * 4 : Math.abs(Math.sin(this.bob)) * 2;
    let ax = 0;
    if (e.blockedBy) ax = Math.sin(time / 70) * 3 * this.facing; // attack lunge
    this.body.setPosition(e.x + ax, e.y - lift);
    this.body.setFlipX(this.facing < 0);
    this.shadow.setPosition(e.x, e.y + s * 0.55);
    const depth = (e.flying ? DEPTH.air : DEPTH.unitBase) + e.y;
    this.body.setDepth(depth);
    this.shadow.setDepth(e.flying ? DEPTH.air - 1 : DEPTH.decal + 1);
    if (this.aura) {
      this.aura.setPosition(e.x, e.y - s * 0.3).setDepth(depth - 0.5);
      this.aura.setAlpha(0.35 + Math.sin(time / 200) * 0.12);
    }

    // status tints
    if (e.hitFlash > 0) this.body.setTintFill(0xffffff);
    else if (e.freezeTime > 0) this.body.setTint(0x9fe7ff);
    else if (e.burnTime > 0 && Math.sin(time / 60) > 0) this.body.setTint(0xffa060);
    else if (e.poisonTime > 0) this.body.setTint(0xa8f080);
    else if (e.slowTime > 0) this.body.setTint(0xa0c8ff);
    else if (e.enraged) this.body.setTint(0xff7070);
    else this.body.clearTint();

    if (!e.boss) {
      const barW = this.hpFg.width;
      const top = e.y - lift - s * 1.25 - 4;
      this.hpBg.setPosition(e.x, top).setDepth(depth + 0.1);
      const ratio = Math.max(0, e.hp / e.maxHp);
      this.hpFg.setPosition(e.x - barW / 2, top).setDepth(depth + 0.2);
      this.hpFg.setScale(ratio, 1);
      this.hpFg.fillColor = ratio > 0.6 ? 0x4ade80 : ratio > 0.3 ? 0xfacc15 : 0xef4444;
      const show = ratio < 0.999;
      this.hpBg.setVisible(show);
      this.hpFg.setVisible(show);
    }
  }

  hide(): void {
    this.active = false;
    this.body.setVisible(false);
    this.shadow.setVisible(false);
    this.hpBg.setVisible(false);
    this.hpFg.setVisible(false);
    this.aura?.setVisible(false);
  }

  destroy(): void {
    this.body.destroy();
    this.shadow.destroy();
    this.hpBg.destroy();
    this.hpFg.destroy();
    this.aura?.destroy();
  }
}

// ------------------------------------------------------------------ Tower view
export class TowerView {
  body: Phaser.GameObjects.Image;
  weapon: Phaser.GameObjects.Image;
  pips: Phaser.GameObjects.Image[] = [];
  private stun?: Phaser.GameObjects.Image;
  private recoil = 0;
  private flash = 0;
  private rot: number;

  constructor(private scene: Phaser.Scene, readonly tower: Tower) {
    this.body = scene.add.image(tower.x, tower.y + 14, `tower_${tower.type}_0`).setOrigin(0.5, TOWER_ANCHOR_Y / TOWER_TEX_H);
    this.weapon = scene.add.image(tower.x, tower.y, `weapon_${tower.type}`);
    this.rot = tower.angle;
    this.refresh();
    // build animation
    this.body.setScale(0.2, 0.2);
    this.weapon.setScale(0.2);
    scene.tweens.add({ targets: [this.body, this.weapon], scale: 1, duration: 320, ease: 'Back.easeOut' });
  }

  refresh(): void {
    const t = this.tower;
    this.body.setTexture(`tower_${t.type}_${t.level}`);
    for (const p of this.pips) p.destroy();
    this.pips = [];
    for (let i = 0; i < t.level; i++) {
      this.pips.push(this.scene.add.image(t.x - (t.level - 1) * 7 + i * 14, t.y + 26, 'ic_star').setScale(0.2));
    }
    const depth = DEPTH.unitBase + t.y + 14;
    this.body.setDepth(depth);
    this.weapon.setDepth(depth + 0.3);
    this.pips.forEach((p) => p.setDepth(depth + 0.4));
  }

  fired(): void {
    this.recoil = 1;
    this.flash = 1;
  }

  sync(dt: number, time: number): void {
    const t = this.tower;
    const baseY = t.y + 14 - towerWeaponOffset(t.level);
    this.recoil = Math.max(0, this.recoil - dt * 6);
    this.flash = Math.max(0, this.flash - dt * 5);
    if (ROTATING.has(t.type)) {
      // smooth turn toward target angle
      let diff = Phaser.Math.Angle.Wrap(t.angle - this.rot);
      this.rot += diff * Math.min(1, dt * 14);
      diff = 0;
      const rx = -Math.cos(this.rot) * this.recoil * 5;
      const ry = -Math.sin(this.rot) * this.recoil * 5;
      this.weapon.setPosition(t.x + rx, baseY + ry);
      this.weapon.setRotation(this.rot);
      this.weapon.setFlipY(Math.cos(this.rot) < 0);
    } else {
      const bob = Math.sin(time / 400 + t.uid) * 2;
      this.weapon.setPosition(t.x, baseY + bob - this.recoil * 3);
      this.weapon.setScale(1 + this.flash * 0.15);
      if (t.type === 'mage' || t.type === 'lightning') this.weapon.setRotation(Math.sin(time / 800) * 0.15);
      if (t.type === 'fire') this.weapon.setScale(1 + Math.sin(time / 90) * 0.04 + this.flash * 0.15, 1 + Math.cos(time / 110) * 0.06 + this.flash * 0.15);
    }
    if (t.disabledTime > 0) {
      this.body.setTint(0x777788);
      this.weapon.setTint(0x777788);
      if (!this.stun) this.stun = this.scene.add.image(t.x, baseY - 26, 'p_star').setTint(0xffee66).setDepth(DEPTH.effects);
      this.stun.setVisible(true).setRotation(time / 150).setPosition(t.x + Math.cos(time / 200) * 10, baseY - 22);
    } else {
      this.body.clearTint();
      if (this.flash > 0.5) this.weapon.setTint(0xffffcc);
      else this.weapon.clearTint();
      this.stun?.setVisible(false);
    }
  }

  destroy(): void {
    this.body.destroy();
    this.weapon.destroy();
    this.pips.forEach((p) => p.destroy());
    this.stun?.destroy();
  }
}

// ------------------------------------------------------------------ Soldier view
export class SoldierView {
  sprite: Phaser.GameObjects.Image;
  hp: Phaser.GameObjects.Rectangle;
  constructor(private scene: Phaser.Scene, readonly soldier: Soldier) {
    this.sprite = scene.add.image(soldier.x, soldier.y - 60, 'soldier').setOrigin(0.5, 0.75);
    this.hp = scene.add.rectangle(soldier.x, soldier.y - 26, 20, 3, 0x60a5fa).setOrigin(0, 0.5);
    scene.tweens.add({ targets: this.sprite, y: soldier.y, duration: 380, ease: 'Bounce.easeOut' });
  }
  sync(time: number): void {
    const s = this.soldier;
    const fighting = !!s.target;
    if (fighting) {
      this.sprite.setTexture(Math.sin(time / 90) > 0 ? 'soldier' : 'soldier_1');
      this.sprite.setFlipX(s.target!.x < s.x);
      this.sprite.x = s.x + Math.sin(time / 60) * 2;
    }
    this.sprite.setDepth(DEPTH.unitBase + s.y);
    const r = Math.max(0, s.hp / s.maxHp);
    this.hp.setPosition(s.x - 10, s.y - 26).setScale(r, 1).setDepth(DEPTH.unitBase + s.y + 0.1);
    this.sprite.setAlpha(s.time < 2 ? 0.5 + Math.sin(time / 80) * 0.3 : 1);
  }
  destroy(fade = true): void {
    if (fade) {
      this.scene.tweens.add({ targets: this.sprite, alpha: 0, y: this.sprite.y - 10, duration: 400, onComplete: () => this.sprite.destroy() });
    } else this.sprite.destroy();
    this.hp.destroy();
  }
}
