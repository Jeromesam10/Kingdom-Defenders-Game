import Phaser from 'phaser';
import { GameSession, type BuildFail, type GameMode, type SessionResult } from '../core/GameSession';
import { getMap, type MapDef } from '../core/data/maps';
import { ABILITIES, ABILITY_ORDER, CHALLENGES, METEOR, REINFORCE, type AbilityId, type ChallengeDef } from '../core/data/meta';
import { TOWER_ORDER, TOWERS, type TowerId } from '../core/data/towers';
import type { Enemy, Projectile, Soldier, Tower } from '../core/entities';
import { applyResult, checkAchievements } from '../core/save';
import { PlacementGrid } from '../core/systems';
import { GameManager } from '../game/GameManager';
import { Effects } from '../render/Effects';
import { ensureMapTexture } from '../render/mapRenderer';
import { decorKey, DECOR_SIZE, ensureDecorTextures, towerWeaponOffset } from '../render/textures';
import { DEPTH, EnemyView, SoldierView, TowerView } from '../render/views';
import { Hud, type HudHost } from '../ui/Hud';
import { C, fadeIn } from '../ui/widgets';

export interface GameSceneData {
  mapId: string;
  mode: GameMode;
  challengeId?: string;
}

const FAIL_MSG: Record<BuildFail, string> = {
  bounds: 'Cannot build outside the battlefield',
  path: 'Cannot build on the road',
  castle: 'Too close to the castle',
  terrain: 'Cannot build on this terrain',
  occupied: 'A tower is already here',
  crowded: 'Too close to another tower',
  gold: 'Not enough gold',
  locked: 'That tower is not allowed here',
  limit: 'Tower limit reached for this challenge',
};

const PROJ_TRAIL: Partial<Record<string, number>> = { orb: 0xc084fc, fireball: 0xff7a1a, poison: 0x9bf04a, ice: 0x7dd3fc };
const ARCING = new Set(['cannonball', 'cluster', 'poison', 'fireball']);

export class GameScene extends Phaser.Scene implements HudHost {
  session!: GameSession;
  speed = 1;
  placing: TowerId | null = null;
  abilityTargeting: AbilityId | null = null;

  private data0!: GameSceneData;
  private map!: MapDef;
  private hud!: Hud;
  private fx!: Effects;
  private enemyViews = new Map<number, EnemyView>();
  private enemyViewPool: EnemyView[] = [];
  private towerViews = new Map<number, TowerView>();
  private projViews = new Map<number, Phaser.GameObjects.Image>();
  private projPool: Phaser.GameObjects.Image[] = [];
  private soldierViews = new Map<number, SoldierView>();
  private castle!: Phaser.GameObjects.Image;
  private ghost!: Phaser.GameObjects.Container;
  private ghostBody!: Phaser.GameObjects.Image;
  private ghostWeapon!: Phaser.GameObjects.Image;
  private ghostRange!: Phaser.GameObjects.Image;
  private ghostCell = { cx: -1, cy: -1 };
  private cellOverlay!: Phaser.GameObjects.Graphics;
  private selectRange!: Phaser.GameObjects.Image;
  private abilityCursor!: Phaser.GameObjects.Image;
  private selected: Tower | null = null;
  private spawnMarkers: Phaser.GameObjects.Image[] = [];
  private ended = false;
  private achTimer = 0;
  private lastTick = -1;
  private isBossMusic = false;

  constructor() {
    super('Game');
  }

  init(data: GameSceneData): void {
    this.data0 = data;
    this.speed = 1;
    this.placing = null;
    this.abilityTargeting = null;
    this.selected = null;
    this.ended = false;
    this.enemyViews = new Map();
    this.enemyViewPool = [];
    this.towerViews = new Map();
    this.projViews = new Map();
    this.projPool = [];
    this.soldierViews = new Map();
    this.spawnMarkers = [];
    this.isBossMusic = false;
  }

  create(): void {
    fadeIn(this, 400);
    const d = this.data0;
    this.map = getMap(d.mapId);
    const challenge: ChallengeDef | undefined = d.challengeId ? CHALLENGES.find((c) => c.id === d.challengeId) : undefined;
    this.session = new GameSession({
      map: this.map,
      mode: d.mode,
      challenge,
      perks: GameManager.save.perks,
    });

    this.buildWorld();
    this.fx = new Effects(this);
    this.hud = new Hud(this, this);
    this.createPlacementVisuals();
    this.bindSessionEvents();
    this.bindInput();

    GameManager.sound.playMusic('battle');
    const modeLabel = d.mode === 'endless' ? 'Endless Survival' : challenge ? `Challenge: ${challenge.name}` : this.map.subtitle;
    this.hud.banner(this.map.name, `${modeLabel}  ·  Build towers along the road, then start the wave`, C.gold, 2600);

    // expose for automated browser tests
    (window as unknown as { __KD__: unknown }).__KD__ = { scene: this, session: this.session, TOWER_ORDER };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
  }

  // ====================================================================== world
  private buildWorld(): void {
    const key = ensureMapTexture(this, this.map, this.session.paths);
    this.add.image(640, 360, key).setDepth(DEPTH.ground);
    ensureDecorTextures(this, this.map.theme);

    for (const dcr of this.session.decor) {
      const v = Math.floor(Math.abs(Math.sin(dcr.x * 12.9898 + dcr.y * 78.233)) * 3) % 3;
      const [, h] = DECOR_SIZE[dcr.kind];
      const img = this.add.image(dcr.x, dcr.y + 6, decorKey(dcr.kind, this.map.theme, v)).setOrigin(0.5, (h - 6) / h);
      img.setScale(dcr.scale).setDepth(dcr.blocking || dcr.kind.includes('tree') || dcr.kind.includes('pine') ? DEPTH.unitBase + dcr.y : DEPTH.decal);
      if (dcr.kind === 'tree' || dcr.kind === 'pine' || dcr.kind === 'snowpine') {
        this.tweens.add({ targets: img, angle: { from: -1.2, to: 1.2 }, duration: 2200 + Math.random() * 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: Math.random() * 1000 });
      }
      if (dcr.kind === 'crystal' || dcr.kind === 'icecrystal') {
        this.tweens.add({ targets: img, alpha: { from: 0.8, to: 1 }, duration: 900 + Math.random() * 800, yoyo: true, repeat: -1 });
      }
    }

    // castle
    const m = this.map;
    this.castle = this.add.image(m.castle.x, m.castle.y + 40, `castle_${m.theme}`).setOrigin(0.5, 0.93).setScale(0.68);
    this.castle.setDepth(DEPTH.unitBase + m.castle.y + 40);
    const flag = this.add.image(m.castle.x - 2, m.castle.y - 74, 'flag').setOrigin(0, 1).setDepth(this.castle.depth + 1).setScale(0.8);
    this.tweens.add({ targets: flag, scaleX: 0.6, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // spawn markers
    for (const p of this.session.paths) {
      const pos = p.positionAt(60);
      const dir = p.directionAt(60);
      const mk = this.add.image(pos.x, pos.y, 'ic_skull').setScale(0.5).setDepth(DEPTH.effects).setAlpha(0.85);
      mk.setData('dir', dir);
      this.tweens.add({ targets: mk, scale: 0.6, duration: 500, yoyo: true, repeat: -1 });
      this.spawnMarkers.push(mk);
    }

    this.addAmbience();
    this.add.image(640, 360, 'vignette').setDisplaySize(1280, 720).setDepth(DEPTH.overlay - 10).setAlpha(0.45);
  }

  private addAmbience(): void {
    const t = this.map.theme;
    const full = { x: { min: 0, max: 1280 }, y: { min: 0, max: 720 } };
    if (t === 'snow') {
      this.add.particles(0, 0, 'p_flake', {
        x: { min: -100, max: 1280 }, y: -10, lifespan: 9000, speedY: { min: 40, max: 90 }, speedX: { min: 10, max: 40 },
        scale: { min: 0.5, max: 1.1 }, alpha: { start: 0.9, end: 0.4 }, rotate: { min: 0, max: 360 }, frequency: 60,
      }).setDepth(DEPTH.overlay - 20);
    } else if (t === 'volcano' || t === 'dragon') {
      this.add.particles(0, 0, 'p_soft', {
        ...full, lifespan: 4000, speedY: { min: -40, max: -15 }, speedX: { min: -10, max: 10 },
        scale: { start: 0.18, end: 0 }, tint: t === 'dragon' ? [0xff4fa3, 0xff7a1a, 0xffd27a] : [0xff7a1a, 0xffb347, 0xff4d1a],
        blendMode: 'ADD', frequency: 90,
      }).setDepth(DEPTH.overlay - 20);
      // pulsing lava glow
      for (const p of this.map.pools ?? []) {
        const glow = this.add.image(p.x, p.y, 'p_soft').setTint(0xff6a1a).setBlendMode(Phaser.BlendModes.ADD).setScale(p.r / 9).setAlpha(0.4).setDepth(DEPTH.decal);
        this.tweens.add({ targets: glow, alpha: 0.15, duration: 1400 + Math.random() * 600, yoyo: true, repeat: -1 });
      }
      if (this.map.river) {
        for (const pt of this.map.river.points) {
          const glow = this.add.image(pt.x, pt.y, 'p_soft').setTint(0xff7a1a).setBlendMode(Phaser.BlendModes.ADD).setScale(5).setAlpha(0.3).setDepth(DEPTH.decal);
          this.tweens.add({ targets: glow, alpha: 0.1, duration: 1200, yoyo: true, repeat: -1, delay: Math.random() * 1000 });
        }
      }
    } else if (t === 'forest') {
      this.add.particles(0, 0, 'p_soft', {
        ...full, lifespan: 5000, speedX: { min: -12, max: 12 }, speedY: { min: -12, max: 12 },
        scale: { start: 0.14, end: 0.02 }, tint: [0xd9ff7a, 0xfff1a8], blendMode: 'ADD', frequency: 220,
        alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, tt: number) => Math.sin(tt * Math.PI) },
      }).setDepth(DEPTH.overlay - 20);
      this.add.particles(0, 0, 'p_leaf', {
        x: { min: 0, max: 1280 }, y: -10, lifespan: 9000, speedY: { min: 30, max: 60 }, speedX: { min: -20, max: 30 },
        rotate: { start: 0, end: 360 }, tint: [0x8a6a2a, 0x6b8a2a, 0xa05a2a], frequency: 700, scale: { min: 0.7, max: 1.1 },
      }).setDepth(DEPTH.overlay - 20);
    } else {
      // grass: drifting cloud shadows, butterflies & water sparkle
      for (let i = 0; i < 3; i++) {
        const c = this.add.image(Phaser.Math.Between(-200, 1280), Phaser.Math.Between(100, 600), 'p_smoke').setTint(0x000000).setAlpha(0.07).setScale(9, 5).setDepth(DEPTH.overlay - 30);
        this.tweens.add({ targets: c, x: c.x + 1700, duration: Phaser.Math.Between(70000, 120000), repeat: -1, onRepeat: () => (c.x = -400) });
      }
      this.add.particles(0, 0, 'p_leaf', {
        ...full, lifespan: 6000, speedX: { min: -25, max: 25 }, speedY: { min: -20, max: 20 },
        tint: [0xffffff, 0xffe066, 0xff9fd0], frequency: 900, scale: { min: 0.6, max: 0.9 },
        alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, tt: number) => Math.sin(tt * Math.PI) },
      }).setDepth(DEPTH.overlay - 20);
    }
    if (t !== 'volcano' && t !== 'dragon') {
      const waterSpots = [...(this.map.pools ?? []).map((p) => ({ x: p.x, y: p.y, r: p.r })), ...(this.map.river?.points ?? []).map((p) => ({ x: p.x, y: p.y, r: 20 }))];
      for (const w of waterSpots) {
        for (let i = 0; i < 3; i++) {
          const s = this.add.image(w.x + Phaser.Math.Between(-w.r * 0.6, w.r * 0.6), w.y + Phaser.Math.Between(-w.r * 0.4, w.r * 0.4), 'p_soft')
            .setScale(0.6, 0.12).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.decal);
          this.tweens.add({ targets: s, alpha: 0.6, duration: 900, yoyo: true, repeat: -1, delay: Math.random() * 2000, repeatDelay: Math.random() * 1500 });
        }
      }
    }
  }

  private createPlacementVisuals(): void {
    this.cellOverlay = this.add.graphics().setDepth(DEPTH.rangeUnder).setVisible(false);
    for (const c of this.session.grid.buildableCells()) {
      this.cellOverlay.fillStyle(0xffffff, 0.06);
      this.cellOverlay.fillRoundedRect(c.cx * 40 + 3, c.cy * 40 + 3, 34, 34, 5);
    }
    this.ghostRange = this.add.image(0, 0, 'range');
    this.ghostBody = this.add.image(0, 14, 'tower_archer_0').setOrigin(0.5, 0.92);
    this.ghostWeapon = this.add.image(0, 0, 'weapon_archer');
    this.ghost = this.add.container(0, 0, [this.ghostRange, this.ghostBody, this.ghostWeapon]).setDepth(DEPTH.effects - 5).setVisible(false);
    this.ghostBody.setAlpha(0.75);
    this.ghostWeapon.setAlpha(0.75);
    this.selectRange = this.add.image(0, 0, 'range').setDepth(DEPTH.rangeUnder + 1).setVisible(false).setTint(0xffe08a);
    this.abilityCursor = this.add.image(0, 0, 'p_ring').setDepth(DEPTH.effects - 4).setVisible(false);
  }

  // ====================================================================== session events
  private bindSessionEvents(): void {
    const ev = this.session.events;
    const snd = GameManager.sound;

    ev.on('enemySpawn', (e: Enemy) => {
      const v = (this.enemyViewPool.pop() ?? new EnemyView(this)).reset(e);
      this.enemyViews.set(e.uid, v);
      const save = GameManager.save;
      if (!save.seenEnemies.includes(e.id)) {
        save.seenEnemies.push(e.id);
        GameManager.persist();
        if (!e.boss) this.hud.enemyCard(e.id);
      }
    });
    ev.on('bossSpawn', (e: Enemy) => {
      this.hud.bossIntro(e);
      this.hud.showBossBar(e);
      snd.play('boss');
      if (GameManager.settings.screenShake) this.cameras.main.shake(800, 0.006);
      if (!this.isBossMusic) {
        this.isBossMusic = true;
        snd.playMusic('boss');
      }
    });
    ev.on('enemyRemoved', (e: Enemy) => {
      const v = this.enemyViews.get(e.uid);
      if (v) {
        v.hide();
        this.enemyViews.delete(e.uid);
        this.enemyViewPool.push(v);
      }
      if (e.boss && !this.session.enemies.some((x) => x.boss && x.alive) && this.isBossMusic) {
        this.isBossMusic = false;
        snd.playMusic('battle');
      }
    });
    ev.on('enemyDeath', (e: Enemy, reward: number) => {
      this.fx.death(e);
      snd.play(e.boss ? 'bossDeath' : 'death');
      this.fx.coinFly(e.x, e.y - (e.flying ? 34 : 0), reward, this.hud.goldPos.x, this.hud.goldPos.y, () => {
        snd.play('coin', 0.6);
        this.hud.flashGold();
      });
      if (e.boss) this.hud.banner(`${e.def.name} defeated!`, `+${reward} gold bounty`, '#7ee787', 2000);
    });
    ev.on('enemyLeak', (e: Enemy, lives: number) => {
      snd.play('leak');
      this.fx.castleHit(this.castle.x, this.castle.y - 40);
      this.fx.floatText(this.castle.x, this.castle.y - 90, `-${lives}`, '#ff5a6a', 24, 40, 900);
      this.castle.setTintFill(0xff6060);
      this.time.delayedCall(90, () => this.castle.clearTint());
      this.tweens.add({ targets: this.castle, x: this.castle.x + 3, duration: 40, yoyo: true, repeat: 2 });
    });
    const lastNumber = new Map<number, number>();
    ev.on('enemyHit', (e: Enemy, dmg: number, crit: boolean) => {
      const now = this.time.now;
      if (!crit && now - (lastNumber.get(e.uid) ?? -1e9) < 260) return;
      lastNumber.set(e.uid, now);
      if (lastNumber.size > 400) lastNumber.clear();
      this.fx.damageNumber(e, dmg, crit);
      if (crit) snd.play('hit');
    });
    ev.on('towerFire', (t: Tower) => {
      this.towerViews.get(t.uid)?.fired();
      const y = t.y + 14 - towerWeaponOffset(t.level);
      const sounds: Record<TowerId, Parameters<typeof snd.play>[0]> = {
        archer: 'arrow', cannon: 'cannon', mage: 'magic', frost: 'frost', poison: 'poison', lightning: 'lightning', sniper: 'sniper', fire: 'fire',
      };
      snd.play(sounds[t.type], 0.7);
      if (t.type === 'cannon' || t.type === 'sniper') this.fx.muzzle(t.x + Math.cos(t.angle) * 22, y + Math.sin(t.angle) * 22, 0xffd27a);
    });
    ev.on('projectileHit', (p: Projectile) => this.fx.hit(p.x, p.y, p.kind));
    ev.on('projectileRemoved', (p: Projectile) => {
      const img = this.projViews.get(p.uid);
      if (img) {
        img.setVisible(false);
        this.projViews.delete(p.uid);
        this.projPool.push(img);
      }
    });
    ev.on('explosion', (x: number, y: number, r: number, kind: string) => {
      this.fx.explosion(x, y, r, kind);
      if (kind === 'meteor') snd.play('explosion', 1.3);
      else if (kind === 'cannonball' || kind === 'cluster') snd.play('explosion', 0.6);
      else if (kind === 'ice') snd.play('frost', 0.5);
    });
    ev.on('cluster', (x: number, y: number, bx: number, by: number) => {
      const b = this.add.image(x, y, 'proj_cluster').setDepth(DEPTH.projectile);
      this.tweens.add({ targets: b, x: bx, duration: 300 });
      this.tweens.add({ targets: b, y: { from: y, to: by }, duration: 300, ease: 'Sine.easeOut', onComplete: () => b.destroy() });
    });
    ev.on('beam', (pts: { x: number; y: number }[], kind: 'lightning' | 'arcane') => this.fx.beam(pts, kind));
    ev.on('plague', (e: Enemy) => this.fx.plague(e.x, e.y));
    ev.on('enemyCast', (e: Enemy, _kind: string, targets: Enemy[]) => {
      this.fx.healPulse(e.x, e.y, targets);
    });
    ev.on('bossAbility', (e: Enemy, kind: string, data?: Tower | Tower[] | null) => {
      if (kind === 'stomp') {
        this.fx.stomp(e.x, e.y);
        snd.play('stomp');
      } else if (kind === 'breath') {
        const t = data as Tower | null;
        const tx = t ? t.x : e.x + 80;
        const ty = t ? t.y : e.y;
        this.fx.breath(e.x, e.y - 20, tx, ty);
        snd.play('breath');
      } else if (kind === 'summon') {
        this.fx.summon(e.x, e.y);
        snd.play('summon');
      } else if (kind === 'enrage') {
        this.fx.enrage(e.x, e.y);
        snd.play('boss');
        this.hud.banner('THE DRAGON IS ENRAGED!', 'It moves faster — finish it!', '#ff6a5a', 1600);
      }
    });
    ev.on('towerPlaced', (t: Tower) => {
      this.towerViews.set(t.uid, new TowerView(this, t));
      this.fx.buildDust(t.x, t.y);
      snd.play('build');
    });
    ev.on('towerUpgraded', (t: Tower) => {
      const v = this.towerViews.get(t.uid);
      v?.refresh();
      this.fx.upgradeSparkle(t.x, t.y - 20);
      snd.play('upgrade');
      if (this.selected === t) this.selectRange.setDisplaySize(t.stats.range * 2, t.stats.range * 2);
    });
    ev.on('towerSold', (t: Tower, value: number) => {
      this.towerViews.get(t.uid)?.destroy();
      this.towerViews.delete(t.uid);
      this.fx.floatText(t.x, t.y - 30, `+${value}`, '#ffd66b', 18);
      this.fx.buildDust(t.x, t.y);
      snd.play('sell');
    });
    ev.on('waveStart', (n: number, def: { boss?: string }) => {
      snd.play('wave');
      const total = Number.isFinite(this.session.totalWaves) ? ` of ${this.session.totalWaves}` : '';
      this.hud.banner(`Wave ${n}`, def.boss ? 'A powerful foe approaches…' : `${this.session.waves.pendingSpawns()} enemies${total ? ` · wave ${n}${total}` : ''}`, def.boss ? '#ff8a7a' : C.gold, 1400);
      for (const m of this.spawnMarkers) this.tweens.add({ targets: m, alpha: 0.2, duration: 400 });
    });
    ev.on('waveCleared', (n: number, reward: number) => {
      this.fx.floatText(640, 150, `Wave ${n} cleared  +${reward} gold`, '#7ee787', 22, 30, 1600);
      snd.play('coin');
      for (const m of this.spawnMarkers) this.tweens.add({ targets: m, alpha: 0.85, duration: 400 });
    });
    ev.on('earlyCall', (bonus: number) => {
      if (bonus > 0) this.fx.floatText(640, 110, `Early call bonus +${bonus}`, '#ffd66b', 18, 24, 1200);
    });
    ev.on('abilityUsed', (id: AbilityId, x: number, y: number, soldiers?: Soldier[]) => {
      switch (id) {
        case 'meteor':
          this.fx.meteorFall(x, y, METEOR.delay);
          snd.play('meteor');
          break;
        case 'heal':
          this.fx.heal(this.castle.x, this.castle.y - 30);
          snd.play('heal');
          this.fx.floatText(this.castle.x, this.castle.y - 100, '+5 lives', '#7ee787', 22);
          break;
        case 'freeze':
          this.fx.freezeAll(this.session.enemies);
          snd.play('freeze');
          break;
        case 'reinforce':
          snd.play('reinforce');
          for (const s of soldiers ?? []) {
            this.soldierViews.set(s.uid, new SoldierView(this, s));
            this.time.delayedCall(380, () => this.fx.dust(s.x, s.y));
          }
          break;
      }
    });
    ev.on('soldierStrike', () => snd.play('clash', 0.5));
    ev.on('soldierDeath', (s: Soldier) => {
      this.soldierViews.get(s.uid)?.destroy();
      this.soldierViews.delete(s.uid);
    });
    ev.on('victory', (r: SessionResult) => this.finish(r));
    ev.on('defeat', (r: SessionResult) => this.finish(r));
  }

  // ====================================================================== input
  private bindInput(): void {
    this.input.mouse?.disableContextMenu();
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onPointerMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0) return; // UI handled it
      if (p.rightButtonReleased()) {
        this.cancelModes();
        return;
      }
      this.onFieldTap(p);
    });

    const kb = this.input.keyboard;
    if (!kb) return;
    TOWER_ORDER.forEach((t) => kb.on(`keydown-${['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT'][TOWER_ORDER.indexOf(t)]}`, () => this.startPlacement(t)));
    ABILITY_ORDER.forEach((id) => kb.on(`keydown-${ABILITIES[id].hotkey}`, () => this.activateAbility(id)));
    kb.on('keydown-ESC', () => {
      if (this.placing || this.abilityTargeting || this.selected) this.cancelModes();
      else this.togglePause();
    });
    kb.on('keydown-SPACE', () => this.togglePause());
    kb.on('keydown-P', () => this.togglePause());
    kb.on('keydown-F', () => this.cycleSpeed());
    kb.on('keydown-N', () => this.callWave());
    kb.on('keydown-U', () => this.upgradeSelected());
    kb.on('keydown-S', () => this.sellSelected());
    kb.on('keydown-T', () => this.cyclePriority());
  }

  private onPointerMove(p: Phaser.Input.Pointer): void {
    if (this.placing && !p.wasTouch) this.moveGhost(p.worldX, p.worldY);
    if (this.abilityTargeting) {
      this.abilityCursor.setPosition(p.worldX, p.worldY).setVisible(true);
      if (this.abilityTargeting === 'reinforce') {
        const near = Math.min(...this.session.paths.map((path) => path.distanceTo({ x: p.worldX, y: p.worldY })));
        this.abilityCursor.setTint(near <= REINFORCE.maxPathDistance ? 0xfacc15 : 0xff4d4d);
      }
    }
  }

  private moveGhost(x: number, y: number): void {
    const { cx, cy } = PlacementGrid.cellAt(x, y);
    this.ghostCell = { cx, cy };
    const c = PlacementGrid.center(cx, cy);
    this.ghost.setPosition(c.x, c.y).setVisible(true);
    const fail = this.session.checkBuild(this.placing!, cx, cy);
    const ok = fail === null;
    this.ghostRange.setTint(ok ? 0x7dff9a : 0xff5a5a);
    this.ghostBody.setTint(ok ? 0xffffff : 0xff7070);
    this.ghostWeapon.setTint(ok ? 0xffffff : 0xff7070);
  }

  private onFieldTap(p: Phaser.Input.Pointer): void {
    GameManager.sound.unlock();
    const x = p.worldX;
    const y = p.worldY;
    if (this.abilityTargeting) {
      const id = this.abilityTargeting;
      const r = this.session.useAbility(id, x, y);
      if (r.ok) this.setAbilityTargeting(null);
      else this.abilityFail(r.reason);
      return;
    }
    if (this.placing) {
      const { cx, cy } = PlacementGrid.cellAt(x, y);
      // touch: first tap previews, second tap on the same cell confirms
      if (p.wasTouch && (cx !== this.ghostCell.cx || cy !== this.ghostCell.cy)) {
        this.moveGhost(x, y);
        return;
      }
      const type = this.placing;
      const r = this.session.placeTower(type, cx, cy);
      if (r.ok) {
        const keep = !!(p.event as MouseEvent | undefined)?.shiftKey && this.session.gold >= this.session.towerCost(type);
        if (!keep) this.stopPlacement();
        else this.moveGhost(x, y);
      } else {
        GameManager.sound.play('error');
        this.hud.toast(FAIL_MSG[r.reason], C.red);
      }
      return;
    }
    // select a tower
    const { cx, cy } = PlacementGrid.cellAt(x, y);
    const t = this.session.towerAt(cx, cy);
    if (t) this.select(t);
    else this.deselect();
  }

  private abilityFail(reason?: string): void {
    GameManager.sound.play('error');
    const msg: Record<string, string> = {
      cooldown: 'Still recharging',
      gold: 'Not enough gold',
      path: 'Reinforcements must be placed on the road',
      full: 'The castle is already at full health',
      disabled: 'Abilities are disabled in this challenge',
    };
    this.hud.toast(msg[reason ?? ''] ?? 'Cannot do that now', C.red);
  }

  // ====================================================================== HudHost actions
  startPlacement(type: TowerId): void {
    if (this.ended) return;
    GameManager.sound.unlock();
    if (!this.session.isTowerAllowed(type)) {
      GameManager.sound.play('error');
      this.hud.toast(FAIL_MSG.locked, C.red);
      return;
    }
    if (this.placing === type) {
      this.stopPlacement();
      return;
    }
    if (this.session.gold < this.session.towerCost(type)) {
      GameManager.sound.play('error');
      this.hud.toast(`Not enough gold for ${TOWERS[type].name} (${this.session.towerCost(type)})`, C.red);
      return;
    }
    this.deselect();
    this.setAbilityTargeting(null);
    this.placing = type;
    GameManager.sound.play('click');
    const r = TOWERS[type].levels[0].stats.range;
    this.ghostRange.setDisplaySize(r * 2, r * 2);
    this.ghostBody.setTexture(`tower_${type}_0`);
    this.ghostWeapon.setTexture(`weapon_${type}`).setPosition(0, 14 - towerWeaponOffset(0));
    this.cellOverlay.setVisible(true);
    const p = this.input.activePointer;
    if (!p.wasTouch && p.worldX > 0) this.moveGhost(p.worldX, p.worldY);
    else this.ghost.setVisible(false);
    this.ghostCell = { cx: -1, cy: -1 };
  }

  private stopPlacement(): void {
    this.placing = null;
    this.ghost.setVisible(false);
    this.cellOverlay.setVisible(false);
  }

  activateAbility(id: AbilityId): void {
    if (this.ended) return;
    GameManager.sound.unlock();
    const s = this.session;
    if (!s.abilities.enabled) return this.abilityFail('disabled');
    if (!s.abilities.ready(id)) return this.abilityFail('cooldown');
    if (s.gold < ABILITIES[id].cost) return this.abilityFail('gold');
    if (ABILITIES[id].targeted) {
      if (this.abilityTargeting === id) {
        this.setAbilityTargeting(null);
        return;
      }
      this.stopPlacement();
      this.deselect();
      this.setAbilityTargeting(id);
      this.hud.toast(id === 'meteor' ? 'Click where the meteor should strike' : 'Click on the road to deploy soldiers', C.gold);
      return;
    }
    const r = s.useAbility(id);
    if (!r.ok) this.abilityFail(r.reason);
  }

  private setAbilityTargeting(id: AbilityId | null): void {
    this.abilityTargeting = id;
    if (!id) {
      this.abilityCursor.setVisible(false);
      return;
    }
    const radius = id === 'meteor' ? METEOR.radius : 50;
    this.abilityCursor.setDisplaySize(radius * 2, radius * 2).setTint(id === 'meteor' ? 0xff7a1a : 0xfacc15);
    const p = this.input.activePointer;
    this.abilityCursor.setPosition(p.worldX, p.worldY).setVisible(!p.wasTouch);
  }

  private select(t: Tower): void {
    this.selected = t;
    this.selectRange.setPosition(t.x, t.y).setDisplaySize(t.stats.range * 2, t.stats.range * 2).setVisible(true);
    this.hud.showTowerPanel(t);
    GameManager.sound.play('click');
  }

  deselect(): void {
    this.selected = null;
    this.selectRange.setVisible(false);
    this.hud.hideTowerPanel();
  }

  private cancelModes(): void {
    this.stopPlacement();
    this.setAbilityTargeting(null);
    this.deselect();
  }

  upgradeSelected(): void {
    const t = this.selected;
    if (!t) return;
    if (!this.session.upgradeTower(t)) {
      GameManager.sound.play('error');
      this.hud.toast(t.maxed ? 'Tower is fully upgraded' : 'Not enough gold', C.red);
    }
  }

  sellSelected(): void {
    const t = this.selected;
    if (!t) return;
    if (this.session.sellTower(t)) this.deselect();
    else {
      GameManager.sound.play('error');
      this.hud.toast('Selling is disabled in this challenge', C.red);
    }
  }

  cyclePriority(): void {
    if (!this.selected) return;
    this.session.cyclePriority(this.selected);
    GameManager.sound.play('click');
  }

  callWave(): void {
    if (this.ended) return;
    GameManager.sound.unlock();
    if (this.session.callNextWave() < 0) GameManager.sound.play('error');
  }

  cycleSpeed(): void {
    this.speed = this.speed >= 3 ? 1 : this.speed + 1;
    GameManager.sound.play('click');
  }

  togglePause(): void {
    if (this.ended) return;
    this.hud.hideTooltip();
    this.scene.launch('Pause', { mapId: this.data0.mapId, mode: this.data0.mode, challengeId: this.data0.challengeId });
    this.scene.pause();
  }

  // ====================================================================== loop
  update(time: number, delta: number): void {
    const dtReal = Math.min(delta, 100) / 1000;
    if (!this.ended) this.session.update(dtReal * this.speed);
    const dt = dtReal * this.speed;
    const s = this.session;

    // countdown ticks
    if (s.waves.canCallNext() && s.waves.countdown <= 5) {
      const sec = Math.ceil(s.waves.countdown);
      if (sec !== this.lastTick) {
        this.lastTick = sec;
        GameManager.sound.play('tick');
      }
    }

    for (const e of s.enemies) this.enemyViews.get(e.uid)?.sync(dt, time);
    for (const v of this.towerViews.values()) v.sync(dt, time);
    for (const sv of this.soldierViews.values()) sv.sync(time);
    this.syncProjectiles(time);
    this.hud.update(time);

    // spawn markers face along their path & pulse during countdown
    if (s.waves.canCallNext()) for (const m of this.spawnMarkers) m.setAlpha(0.6 + Math.sin(time / 200) * 0.3);

    if (this.selected && !s.towers.includes(this.selected)) this.deselect();

    // live achievements (checked once per second)
    this.achTimer += dtReal;
    if (this.achTimer > 1 && !this.ended) {
      this.achTimer = 0;
      const unlocked = checkAchievements(GameManager.save, s.stats, s.gold, s.waveNumber, s.mode);
      if (unlocked.length) {
        for (const id of unlocked) {
          this.hud.achievement(id);
          s.economy.add(50);
        }
        GameManager.sound.play('achievement');
        GameManager.persist();
      }
    }
  }

  private syncProjectiles(time: number): void {
    for (const p of this.session.projectiles) {
      if (!p.active) continue;
      let img = this.projViews.get(p.uid);
      if (!img) {
        img = this.projPool.pop() ?? this.add.image(0, 0, 'proj_arrow');
        img.setTexture(`proj_${p.kind}`).setVisible(true).setDepth(DEPTH.projectile).setAlpha(1).setScale(1);
        if (p.kind === 'fireball' || p.kind === 'orb') img.setBlendMode(Phaser.BlendModes.ADD);
        else img.setBlendMode(Phaser.BlendModes.NORMAL);
        this.projViews.set(p.uid, img);
      }
      let y = p.y;
      if (ARCING.has(p.kind) && p.flight > 0) {
        const t = Math.min(1, p.elapsed / Math.max(0.05, p.flight));
        y -= Math.sin(t * Math.PI) * Math.min(60, p.flight * 120);
      }
      img.setPosition(p.x, y);
      if (p.kind === 'cannonball' || p.kind === 'poison') img.setRotation(time / 100);
      else img.setRotation(p.angle);
      const trail = PROJ_TRAIL[p.kind];
      if (trail !== undefined && Math.random() < 0.6) this.fx.trailAt(p.x, y, trail);
    }
  }

  // ====================================================================== end of match
  private finish(r: SessionResult): void {
    if (this.ended) return;
    this.ended = true;
    this.cancelModes();
    const save = GameManager.save;
    const rewards = applyResult(save, r, this.session.stats);
    GameManager.persist();
    if (r.victory) {
      GameManager.sound.jingle('victory');
      this.hud.banner('VICTORY!', 'The kingdom is safe', '#ffd66b', 1400);
    } else {
      GameManager.sound.jingle('defeat');
      this.cameras.main.shake(500, 0.01);
      this.hud.banner(r.mode === 'endless' ? 'THE WALLS HAVE FALLEN' : 'DEFEAT', r.mode === 'endless' ? `You survived ${r.wavesCompleted} waves` : 'The castle has fallen', '#ff7b72', 1400);
    }
    this.time.delayedCall(1700, () => {
      this.scene.launch('Result', { result: r, rewards, data: this.data0, stats: { kills: this.session.stats.kills, towers: this.session.stats.towersBuilt } });
      this.scene.pause();
    });
  }

  private cleanup(): void {
    this.session.events.clear();
    for (const v of this.enemyViews.values()) v.destroy();
    for (const v of this.enemyViewPool) v.destroy();
    this.input.keyboard?.removeAllListeners();
  }
}
