import Phaser from 'phaser';
import type { GameSession } from '../core/GameSession';
import { ENEMIES, type EnemyId } from '../core/data/enemies';
import { ABILITIES, ABILITY_ORDER, ACHIEVEMENTS, type AbilityId } from '../core/data/meta';
import { TOWER_ORDER, TOWERS, type TowerId, type TowerStats } from '../core/data/towers';
import type { Enemy, Tower } from '../core/entities';
import { DEPTH } from '../render/views';
import { Button, C, drawPanel, txt } from './widgets';

export interface HudHost {
  session: GameSession;
  speed: number;
  placing: TowerId | null;
  abilityTargeting: AbilityId | null;
  startPlacement(type: TowerId): void;
  activateAbility(id: AbilityId): void;
  callWave(): void;
  togglePause(): void;
  cycleSpeed(): void;
  upgradeSelected(): void;
  sellSelected(): void;
  cyclePriority(): void;
  deselect(): void;
}

const PRIORITY_LABEL: Record<string, string> = { first: 'First', last: 'Last', strongest: 'Strongest', weakest: 'Weakest', closest: 'Closest' };

interface ShopSlot {
  type: TowerId;
  c: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  cost: Phaser.GameObjects.Text;
  icon: Phaser.GameObjects.Image;
  lock?: Phaser.GameObjects.Image;
  state: string;
}

interface AbilitySlot {
  id: AbilityId;
  c: Phaser.GameObjects.Container;
  dial: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  icon: Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Arc;
}

export class Hud {
  readonly root: Phaser.GameObjects.Container;
  private goldText: Phaser.GameObjects.Text;
  private livesText: Phaser.GameObjects.Text;
  private waveText: Phaser.GameObjects.Text;
  private enemiesText: Phaser.GameObjects.Text;
  private goldIcon: Phaser.GameObjects.Image;
  private heartIcon: Phaser.GameObjects.Image;
  private waveBtn: Button;
  private waveInfo: Phaser.GameObjects.Text;
  private speedBtn: Button;
  private shop: ShopSlot[] = [];
  private abilities: AbilitySlot[] = [];
  private tooltip: Phaser.GameObjects.Container;
  private tooltipBg: Phaser.GameObjects.Graphics;
  private tooltipText: Phaser.GameObjects.Text;
  private panel?: Phaser.GameObjects.Container;
  private panelTower: Tower | null = null;
  private panelRefresh?: () => void;
  private bossBar?: { c: Phaser.GameObjects.Container; fill: Phaser.GameObjects.Rectangle; trail: Phaser.GameObjects.Rectangle; text: Phaser.GameObjects.Text; enemy: Enemy };
  private lastGold = -1;
  private lastLives = -1;
  private notices: Phaser.GameObjects.Container[] = [];
  readonly goldPos = { x: 46, y: 28 };

  constructor(private scene: Phaser.Scene, private host: HudHost) {
    this.root = scene.add.container(0, 0).setDepth(DEPTH.hud);
    const s = host.session;

    // ---------------- resource bar
    const top = scene.add.graphics();
    drawPanel(top, 8, 6, 430, 46, { radius: 12, alpha: 0.88 });
    this.root.add(top);
    this.goldIcon = scene.add.image(this.goldPos.x, this.goldPos.y, 'ic_coin').setScale(0.48);
    this.goldText = txt(scene, 66, 29, '0', 21, C.gold, { origin: [0, 0.5] });
    this.heartIcon = scene.add.image(162, 29, 'ic_heart').setScale(0.44);
    this.livesText = txt(scene, 180, 29, '20', 21, '#ff9aa8', { origin: [0, 0.5] });
    const waveIcon = scene.add.image(248, 29, 'ic_wave').setScale(0.4);
    this.waveText = txt(scene, 266, 29, '0/20', 19, C.text, { origin: [0, 0.5] });
    const skull = scene.add.image(360, 29, 'ic_skull').setScale(0.36);
    this.enemiesText = txt(scene, 376, 29, '0', 19, C.text, { origin: [0, 0.5] });
    this.root.add([this.goldIcon, this.goldText, this.heartIcon, this.livesText, waveIcon, this.waveText, skull, this.enemiesText]);

    // ---------------- wave button
    this.waveBtn = new Button(scene, 640, 30, 280, 44, 'Start Wave 1', () => host.callWave(), { color: 'green', icon: 'ic_play', fontSize: 17 });
    this.waveInfo = txt(scene, 640, 62, '', 13, C.text, { origin: [0.5, 0] });
    this.root.add([this.waveBtn, this.waveInfo]);

    // ---------------- speed & pause
    this.speedBtn = new Button(scene, 1150, 30, 70, 44, '1x', () => host.cycleSpeed(), { color: 'blue', fontSize: 18 });
    const pauseBtn = new Button(scene, 1234, 30, 70, 44, '', () => host.togglePause(), { color: 'dark', icon: 'ic_pause' });
    this.root.add([this.speedBtn, pauseBtn]);

    // ---------------- tower shop
    const shopBg = scene.add.graphics();
    const slotW = 74;
    const shopX = 640 - (TOWER_ORDER.length * slotW) / 2 - 8;
    drawPanel(shopBg, shopX, 642, TOWER_ORDER.length * slotW + 16, 74, { radius: 14, alpha: 0.9 });
    this.root.add(shopBg);
    TOWER_ORDER.forEach((type, i) => {
      const x = shopX + 8 + i * slotW + slotW / 2;
      const y = 679;
      const c = scene.add.container(x, y);
      const bg = scene.add.graphics();
      const icon = scene.add.image(0, -4, `icon_tower_${type}`).setScale(0.56);
      const key = txt(scene, -30, -30, TOWERS[type].hotkey, 12, C.muted);
      const costIcon = scene.add.image(-14, 24, 'ic_coin').setScale(0.22);
      const cost = txt(scene, -6, 24, `${s.towerCost(type)}`, 14, C.gold, { origin: [0, 0.5] });
      c.add([bg, icon, key, costIcon, cost]);
      c.setSize(slotW - 6, 66);
      c.setInteractive({ useHandCursor: true });
      const slot: ShopSlot = { type, c, bg, cost, icon, state: '' };
      if (!s.isTowerAllowed(type)) {
        slot.lock = scene.add.image(0, -6, 'ic_lock').setScale(0.45);
        c.add(slot.lock);
      }
      c.on('pointerover', () => {
        this.showTowerTooltip(type, x, 634);
        scene.tweens.add({ targets: c, y: y - 4, duration: 90 });
      });
      c.on('pointerout', () => {
        this.hideTooltip();
        scene.tweens.add({ targets: c, y, duration: 90 });
      });
      c.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
        ev?.stopPropagation?.();
        host.startPlacement(type);
      });
      this.shop.push(slot);
      this.root.add(c);
    });

    // ---------------- abilities
    const abBg = scene.add.graphics();
    drawPanel(abBg, 8, 642, 278, 74, { radius: 14, alpha: 0.9 });
    this.root.add(abBg);
    ABILITY_ORDER.forEach((id, i) => {
      const x = 44 + i * 68;
      const y = 676;
      const def = ABILITIES[id];
      const c = scene.add.container(x, y);
      const ring = scene.add.circle(0, 0, 29, 0x1a1430).setStrokeStyle(3, def.color);
      const icon = scene.add.image(0, -3, `ic_${id}`).setScale(0.62);
      const dial = scene.add.graphics();
      const label = txt(scene, 0, 4, '', 17, C.text, { origin: 0.5 });
      const key = txt(scene, -26, -32, def.hotkey, 12, C.muted);
      const cost = txt(scene, 0, 27, `${def.cost}`, 12, C.gold, { origin: 0.5 });
      c.add([ring, icon, dial, label, key, cost]);
      c.setSize(60, 60);
      c.setInteractive({ useHandCursor: true });
      c.on('pointerover', () => this.showTooltip(`${def.name}  ·  ${def.cost} gold  ·  ${Math.round(s.abilities.maxCooldown(id))}s cooldown\n${def.desc}${def.targeted ? '\nClick the battlefield to aim.' : ''}`, x + 120, 632, 300));
      c.on('pointerout', () => this.hideTooltip());
      c.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
        ev?.stopPropagation?.();
        host.activateAbility(id);
      });
      if (!s.abilities.enabled) c.setAlpha(0.35);
      this.abilities.push({ id, c, dial, label, icon, ring });
      this.root.add(c);
    });

    // ---------------- tooltip
    this.tooltip = scene.add.container(0, 0).setVisible(false);
    this.tooltipBg = scene.add.graphics();
    this.tooltipText = txt(scene, 0, 0, '', 14, C.text, { lineSpacing: 4 });
    this.tooltip.add([this.tooltipBg, this.tooltipText]);
    this.root.add(this.tooltip);
  }

  // ------------------------------------------------------------------ tooltips
  private showTooltip(text: string, cx: number, bottomY: number, width = 280): void {
    this.tooltipText.setText(text).setWordWrapWidth(width - 24);
    const w = Math.max(160, Math.min(width, this.tooltipText.width + 24));
    const h = this.tooltipText.height + 20;
    const x = Phaser.Math.Clamp(cx - w / 2, 8, 1272 - w);
    const y = bottomY - h;
    this.tooltipBg.clear();
    drawPanel(this.tooltipBg, x, y, w, h, { radius: 10, alpha: 0.96, inner: false });
    this.tooltipText.setPosition(x + 12, y + 10);
    this.tooltip.setVisible(true);
  }

  private showTowerTooltip(type: TowerId, cx: number, bottomY: number): void {
    const def = TOWERS[type];
    const st = def.levels[0].stats;
    const s = this.host.session;
    const lines = [
      `${def.name}  ·  ${s.towerCost(type)} gold   [${def.hotkey}]`,
      def.description,
      `Damage ${st.damage}  ·  Range ${st.range}  ·  ${st.rate.toFixed(2)}/s`,
      `${def.special}  ·  ${def.damageType} damage`,
      `Upgrades: ${def.levels.slice(1).map((l) => l.name).join(' → ')}`,
    ];
    if (!s.isTowerAllowed(type)) lines.push('Not allowed in this challenge.');
    this.showTooltip(lines.join('\n'), cx, bottomY, 360);
  }

  hideTooltip(): void {
    this.tooltip.setVisible(false);
  }

  // ------------------------------------------------------------------ per-frame update
  update(time: number): void {
    const s = this.host.session;
    const gold = s.gold;
    if (gold !== this.lastGold) {
      if (this.lastGold >= 0) this.scene.tweens.add({ targets: this.goldText, scale: { from: 1.18, to: 1 }, duration: 160 });
      this.goldText.setText(`${gold}`);
      this.lastGold = gold;
    }
    if (s.lives !== this.lastLives) {
      if (this.lastLives >= 0 && s.lives < this.lastLives) {
        this.scene.tweens.add({ targets: this.heartIcon, scale: { from: 0.7, to: 0.44 }, duration: 300 });
        this.livesText.setColor('#ff4d5e');
        this.scene.time.delayedCall(300, () => this.livesText.setColor('#ff9aa8'));
      }
      this.livesText.setText(`${s.lives}`);
      this.lastLives = s.lives;
    }
    const total = Number.isFinite(s.totalWaves) ? `${s.totalWaves}` : '∞';
    this.waveText.setText(`${s.waveNumber}/${total}`);
    this.enemiesText.setText(`${s.remainingEnemies}`);
    this.speedBtn.setText(`${this.host.speed}x`);

    // wave button
    const w = s.waves;
    if (w.canCallNext()) {
      const bonus = w.earlyBonus();
      this.waveBtn.setEnabled(true).setColor('green');
      if (w.state === 'pre') this.waveBtn.setText(`Start Wave 1  (${Math.ceil(w.countdown)}s)`);
      else this.waveBtn.setText(`Wave ${w.current + 1} in ${Math.ceil(w.countdown)}s · +${bonus}g`);
      const next = w.waveDef(w.current);
      this.waveInfo.setText(`Next: ${this.describeWave(next.groups)}${next.boss ? '  ·  BOSS' : ''}`);
      this.waveInfo.setColor(next.boss ? '#ff9a8a' : C.text);
      if (w.countdown < 5) this.waveBtn.setScale(1 + Math.max(0, Math.sin(time / 120)) * 0.05);
    } else if (w.state === 'spawning') {
      this.waveBtn.setEnabled(false).setText(`Wave ${w.current} incoming!`).setScale(1);
      this.waveInfo.setText(`${w.pendingSpawns()} still to arrive`);
      this.waveInfo.setColor(C.muted);
    } else {
      this.waveBtn.setEnabled(false).setText('Final wave — hold the line!').setScale(1);
      this.waveInfo.setText('');
    }

    // shop affordability
    for (const slot of this.shop) {
      const allowed = s.isTowerAllowed(slot.type);
      const cost = s.towerCost(slot.type);
      const afford = s.gold >= cost;
      const selected = this.host.placing === slot.type;
      const state = `${allowed}-${afford}-${selected}`;
      if (state !== slot.state) {
        slot.state = state;
        slot.bg.clear();
        slot.bg.fillStyle(selected ? 0x4a3a10 : 0x241c3e, 1);
        slot.bg.fillRoundedRect(-34, -32, 68, 64, 10);
        slot.bg.lineStyle(2, selected ? 0xffe08a : afford && allowed ? 0x8a6a2c : 0x3a3256, 1);
        slot.bg.strokeRoundedRect(-34, -32, 68, 64, 10);
        slot.cost.setColor(afford ? C.gold : C.red);
        slot.icon.setAlpha(allowed ? (afford ? 1 : 0.45) : 0.2);
      }
    }

    // ability dials
    for (const a of this.abilities) {
      const cd = s.abilities.cooldowns[a.id];
      const max = s.abilities.maxCooldown(a.id);
      a.dial.clear();
      const targeting = this.host.abilityTargeting === a.id;
      a.ring.setStrokeStyle(targeting ? 5 : 3, targeting ? 0xffffff : ABILITIES[a.id].color);
      if (cd > 0) {
        a.dial.fillStyle(0x000000, 0.6);
        a.dial.slice(0, 0, 28, -Math.PI / 2, -Math.PI / 2 + (cd / max) * Math.PI * 2, false);
        a.dial.fillPath();
        a.label.setText(`${Math.ceil(cd)}`);
        a.icon.setAlpha(0.6);
      } else {
        a.label.setText('');
        const afford = s.gold >= ABILITIES[a.id].cost;
        a.icon.setAlpha(afford && s.abilities.enabled ? 1 : 0.4);
        if (afford && s.abilities.enabled) a.icon.setScale(0.62 + Math.max(0, Math.sin(time / 300)) * 0.03);
      }
    }

    if (this.panelRefresh) this.panelRefresh();
    this.updateBossBar();
  }

  private describeWave(groups: { enemy: EnemyId; count: number }[]): string {
    const counts = new Map<EnemyId, number>();
    for (const g of groups) counts.set(g.enemy, (counts.get(g.enemy) ?? 0) + g.count);
    return [...counts.entries()].map(([id, n]) => `${ENEMIES[id].name} ×${n}`).join(', ');
  }

  // ------------------------------------------------------------------ tower panel
  showTowerPanel(t: Tower): void {
    this.hideTowerPanel();
    const s = this.host.session;
    this.panelTower = t;
    const x = t.x > 820 ? 16 : 1004;
    const y = 104;
    const W = 262;
    const H = 446;
    const c = this.scene.add.container(0, 0);
    const bg = this.scene.add.graphics();
    drawPanel(bg, x, y, W, H, { radius: 14, alpha: 0.95 });
    c.add(bg);
    const icon = this.scene.add.image(x + 44, y + 48, `icon_tower_${t.type}`).setScale(0.62);
    const name = txt(this.scene, x + 84, y + 20, t.def.name, 18, C.gold);
    const lvl = txt(this.scene, x + 84, y + 44, '', 14, C.text);
    const pipCont = this.scene.add.container(0, 0);
    const close = new Button(this.scene, x + W - 22, y + 20, 30, 30, '', () => this.host.deselect(), { color: 'dark', icon: 'ic_close', sound: true });
    c.add([icon, name, lvl, pipCont, close]);

    const statRows = ['Damage', 'Range', 'Attack speed', 'DPS', 'Special'];
    const statTexts = statRows.map((label, i) => {
      c.add(txt(this.scene, x + 18, y + 96 + i * 26, label, 14, C.muted));
      const v = txt(this.scene, x + W - 18, y + 96 + i * 26, '', 14, C.text, { origin: [1, 0] });
      c.add(v);
      return v;
    });
    const nextTitle = txt(this.scene, x + 18, y + 232, '', 15, C.green, { wordWrap: { width: W - 36 } });
    const nextDesc = txt(this.scene, x + 18, y + 254, '', 13, C.text, { wordWrap: { width: W - 36 } });
    c.add([nextTitle, nextDesc]);

    const upBtn = new Button(this.scene, x + W / 2, y + 320, W - 36, 44, '', () => this.host.upgradeSelected(), { color: 'green', fontSize: 16, icon: 'ic_coin', iconScale: 0.7 });
    const prioBtn = new Button(this.scene, x + W / 2, y + 370, W - 36, 36, '', () => this.host.cyclePriority(), { color: 'blue', fontSize: 15, icon: 'ic_target', iconScale: 0.8 });
    const sellBtn = new Button(this.scene, x + W / 2, y + 414, W - 36, 36, '', () => this.host.sellSelected(), { color: 'red', fontSize: 15 });
    c.add([upBtn, prioBtn, sellBtn]);
    const stats = txt(this.scene, x + 18, y + 72, '', 12, C.muted);
    c.add(stats);

    const fmt = (st: TowerStats) => {
      const sp: string[] = [];
      if (st.splash) sp.push(`splash ${st.splash}`);
      if (st.slow) sp.push(`slow ${Math.round(st.slow * 100)}%`);
      if (st.dot) sp.push(`${t.def.projectile === 'poison' ? 'poison' : 'burn'} ${st.dot}/s`);
      if (st.chains) sp.push(`chains ${st.chains}`);
      if (st.pierce) sp.push(`pierce ${st.pierce}`);
      if (st.critChance) sp.push(`crit ${Math.round(st.critChance * 100)}%`);
      if (st.freezeChance) sp.push(`freeze ${Math.round(st.freezeChance * 100)}%`);
      if (st.stunChance) sp.push(`stun ${Math.round(st.stunChance * 100)}%`);
      if (st.armorPen) sp.push(`armor pen ${Math.round(st.armorPen * 100)}%`);
      if (st.magicPen) sp.push(`magic pen ${Math.round(st.magicPen * 100)}%`);
      return sp.join(', ') || (t.def.canHitAir ? 'hits air' : 'ground only');
    };

    let lastKey = '';
    this.panelRefresh = () => {
      const st = t.stats;
      const next = t.nextStats();
      const upCost = s.upgradeCost(t);
      const key = `${t.level}-${s.gold >= (upCost ?? Infinity)}-${t.priority}-${t.kills}-${Math.floor(t.damageDealt / 50)}`;
      if (key === lastKey) return;
      lastKey = key;
      lvl.setText(`${t.levelName} · Level ${t.level + 1}/4`);
      pipCont.removeAll(true);
      for (let i = 0; i < 4; i++) pipCont.add(this.scene.add.image(x + 92 + i * 20, y + 74, i <= t.level ? 'ic_star' : 'ic_star_empty').setScale(0.26));
      const diff = (a: number, b: number | undefined, d = 0) => (b !== undefined && b !== a ? `${a.toFixed(d)} → ${b.toFixed(d)}` : a.toFixed(d));
      statTexts[0].setText(diff(st.damage, next?.damage));
      statTexts[1].setText(diff(st.range, next?.range));
      statTexts[2].setText(`${diff(st.rate, next?.rate, 2)}/s`);
      statTexts[3].setText(next ? `${t.dps().toFixed(0)} → ${t.dps(next).toFixed(0)}` : t.dps().toFixed(0));
      statTexts[4].setText(fmt(st)).setWordWrapWidth(150);
      for (let i = 0; i < 4; i++) statTexts[i].setColor(next ? C.green : C.text);
      statTexts[4].setFontSize(12);
      stats.setText(`Kills ${t.kills} · Damage ${Math.round(t.damageDealt)}`);
      stats.setPosition(x + 18, y + 236 + 120);
      stats.setVisible(false);
      if (next && upCost !== null) {
        const lv = t.def.levels[t.level + 1];
        nextTitle.setText(`Next: ${lv.name}`);
        nextDesc.setText(`${lv.desc}\nKills ${t.kills} · Damage dealt ${Math.round(t.damageDealt)}`);
        upBtn.setText(`Upgrade  ${upCost}`).setEnabled(s.gold >= upCost);
      } else {
        nextTitle.setText('Maximum level reached');
        nextDesc.setText(`${t.def.levels[t.level].desc}\nKills ${t.kills} · Damage dealt ${Math.round(t.damageDealt)}`);
        upBtn.setText('MAX LEVEL').setEnabled(false);
      }
      prioBtn.setText(`Target: ${PRIORITY_LABEL[t.priority]}`);
      sellBtn.setText(s.noSelling ? 'Selling disabled' : `Sell for ${t.sellValue()}`).setEnabled(!s.noSelling);
    };
    this.panelRefresh();
    c.setAlpha(0);
    c.x = x > 600 ? 30 : -30;
    this.scene.tweens.add({ targets: c, alpha: 1, x: 0, duration: 160, ease: 'Quad.easeOut' });
    this.panel = c;
    this.root.add(c);
  }

  hideTowerPanel(): void {
    this.panel?.destroy();
    this.panel = undefined;
    this.panelTower = null;
    this.panelRefresh = undefined;
  }

  get selectedTower(): Tower | null {
    return this.panelTower;
  }

  // ------------------------------------------------------------------ boss bar
  showBossBar(e: Enemy): void {
    this.bossBar?.c.destroy();
    const c = this.scene.add.container(640, 100);
    const bg = this.scene.add.graphics();
    drawPanel(bg, -260, -8, 520, 44, { radius: 10, alpha: 0.92, border: 0xff6a5a });
    const trail = this.scene.add.rectangle(-240, 22, 480, 12, 0xffe08a).setOrigin(0, 0.5);
    const fill = this.scene.add.rectangle(-240, 22, 480, 12, 0xe11d48).setOrigin(0, 0.5);
    const frame = this.scene.add.rectangle(-240, 22, 480, 12).setOrigin(0, 0.5).setStrokeStyle(2, 0x000000);
    const skull = this.scene.add.image(-246, 6, 'ic_skull').setScale(0.4);
    const text = txt(this.scene, 0, 6, e.def.name.toUpperCase(), 15, '#ffd0c8', { origin: 0.5 });
    c.add([bg, trail, fill, frame, skull, text]);
    c.setAlpha(0);
    this.scene.tweens.add({ targets: c, alpha: 1, y: 104, duration: 300 });
    this.bossBar = { c, fill, trail, text, enemy: e };
    this.root.add(c);
  }

  private updateBossBar(): void {
    const b = this.bossBar;
    if (!b) return;
    const e = b.enemy;
    if (!e.alive || !this.host.session.enemies.includes(e)) {
      const boss = this.host.session.enemies.find((x) => x.boss && x.alive);
      if (boss) {
        this.showBossBar(boss);
        return;
      }
      this.scene.tweens.add({ targets: b.c, alpha: 0, duration: 400, onComplete: () => b.c.destroy() });
      this.bossBar = undefined;
      return;
    }
    const r = Math.max(0, e.hp / e.maxHp);
    b.fill.setScale(r, 1);
    if (b.trail.scaleX > r) b.trail.setScale(Math.max(r, b.trail.scaleX - 0.004), 1);
    b.text.setText(`${e.def.name.toUpperCase()}  ${Math.ceil(e.hp)} / ${e.maxHp}${e.enraged ? '  · ENRAGED' : ''}`);
  }

  // ------------------------------------------------------------------ notices
  toast(msg: string, color = C.text): void {
    const t = txt(this.scene, 640, 600, msg, 19, color, { origin: 0.5, backgroundColor: 'rgba(20,14,40,0.88)', padding: { x: 14, y: 8 } });
    t.setDepth(DEPTH.hud + 20);
    this.scene.tweens.add({ targets: t, y: 586, duration: 160 });
    this.scene.tweens.add({ targets: t, alpha: 0, delay: 1300, duration: 400, onComplete: () => t.destroy() });
  }

  banner(title: string, subtitle: string, color = C.gold, dur = 1800): void {
    const c = this.scene.add.container(640, 250).setDepth(DEPTH.hud + 10);
    const bg = this.scene.add.graphics();
    bg.fillStyle(0x000000, 0.5);
    bg.fillRect(-640, -46, 1280, 92);
    bg.fillStyle(0xe3b85c, 0.8);
    bg.fillRect(-640, -46, 1280, 2);
    bg.fillRect(-640, 44, 1280, 2);
    const t1 = txt(this.scene, 0, -12, title, 40, color, { origin: 0.5, title: true });
    const t2 = txt(this.scene, 0, 26, subtitle, 17, C.text, { origin: 0.5 });
    c.add([bg, t1, t2]);
    c.setAlpha(0).setScale(1, 0.2);
    this.scene.tweens.add({ targets: c, alpha: 1, scaleY: 1, duration: 220, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: c, alpha: 0, delay: dur, duration: 400, onComplete: () => c.destroy() });
  }

  bossIntro(e: Enemy): void {
    const c = this.scene.add.container(0, 0).setDepth(DEPTH.hud + 12);
    const bg = this.scene.add.graphics();
    bg.fillStyle(0x200000, 0.7);
    bg.fillRect(0, 200, 1280, 200);
    bg.fillStyle(0xff4d3d, 0.9);
    bg.fillRect(0, 200, 1280, 3);
    bg.fillRect(0, 397, 1280, 3);
    const img = this.scene.add.image(-200, 300, `enemy_${e.id}_0`).setScale(2.4);
    const t1 = txt(this.scene, 1500, 270, e.def.name.toUpperCase(), 50, '#ff8a7a', { origin: [0, 0.5], title: true });
    const t2 = txt(this.scene, 1500, 330, e.def.desc, 18, C.text, { origin: [0, 0.5], wordWrap: { width: 640 } });
    const t3 = txt(this.scene, 1500, 228, 'A BOSS APPROACHES', 18, '#ffd0c8', { origin: [0, 0.5] });
    c.add([bg, img, t1, t2, t3]);
    c.setAlpha(0);
    this.scene.tweens.add({ targets: c, alpha: 1, duration: 200 });
    this.scene.tweens.add({ targets: img, x: 320, duration: 500, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: [t1, t2, t3], x: 480, duration: 500, delay: 100, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: c, alpha: 0, delay: 2800, duration: 500, onComplete: () => c.destroy() });
  }

  private cardQueue: EnemyId[] = [];

  enemyCard(id: EnemyId): void {
    if (this.notices.length >= 3) {
      this.cardQueue.push(id);
      return;
    }
    const d = ENEMIES[id];
    const used = new Set(this.notices.map((n) => n.getData('slot') as number));
    let slot = 0;
    while (used.has(slot)) slot++;
    const y0 = 130 + slot * 96;
    const c = this.scene.add.container(1300, y0).setDepth(DEPTH.hud + 8);
    const bg = this.scene.add.graphics();
    drawPanel(bg, 0, 0, 300, 86, { radius: 12, alpha: 0.95, border: 0x9ad0ff });
    const img = this.scene.add.image(44, 44, `enemy_${id}_0`).setScale(Math.min(1.4, 52 / (d.size * 3.6)) * 1.6);
    const t1 = txt(this.scene, 88, 10, `NEW ENEMY: ${d.name}`, 14, C.blue);
    const t2 = txt(this.scene, 88, 32, d.desc, 12, C.text, { wordWrap: { width: 200 } });
    const resist = [d.armor > 0.3 ? `Armor ${Math.round(d.armor * 100)}%` : '', d.magicResist > 0.3 ? `Magic res ${Math.round(d.magicResist * 100)}%` : '', d.flying ? 'Flying' : ''].filter(Boolean).join(' · ');
    const t3 = txt(this.scene, 88, 66, resist || `HP ${d.hp} · Speed ${d.speed}`, 11, C.muted);
    c.add([bg, img, t1, t2, t3]);
    c.setData('slot', slot);
    this.notices.push(c);
    this.root.add(c);
    this.scene.tweens.add({ targets: c, x: 970, duration: 350, ease: 'Back.easeOut' });
    this.scene.tweens.add({
      targets: c,
      x: 1300,
      delay: 5500,
      duration: 350,
      onComplete: () => {
        this.notices = this.notices.filter((n) => n !== c);
        c.destroy();
        const next = this.cardQueue.shift();
        if (next) this.enemyCard(next);
      },
    });
  }

  achievement(id: string): void {
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (!a) return;
    const c = this.scene.add.container(640, -60).setDepth(DEPTH.hud + 15);
    const bg = this.scene.add.graphics();
    drawPanel(bg, -220, -40, 440, 80, { radius: 14, alpha: 0.97 });
    const icon = this.scene.add.image(-178, 0, `ic_${a.icon}`).setScale(0.6);
    const t1 = txt(this.scene, -136, -30, `Achievement: ${a.name}`, 16, C.gold);
    const t2 = txt(this.scene, -136, -7, a.desc, 12, C.text, { wordWrap: { width: 340 } });
    const t3 = txt(this.scene, -136, 14, `+${a.xp} XP  ·  +50 gold`, 12, C.green);
    c.add(t3);
    c.add([bg, icon, t1, t2]);
    this.root.add(c);
    this.scene.tweens.add({ targets: c, y: 140, duration: 400, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: c, y: -60, delay: 3600, duration: 400, onComplete: () => c.destroy() });
  }

  flashGold(): void {
    this.scene.tweens.add({ targets: this.goldIcon, scale: { from: 0.65, to: 0.48 }, duration: 200 });
  }
}
