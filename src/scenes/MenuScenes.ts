import Phaser from 'phaser';
import { MAPS } from '../core/data/maps';
import { ACHIEVEMENTS, CHALLENGES } from '../core/data/meta';
import { TOWERS } from '../core/data/towers';
import { Path } from '../core/Path';
import { isMapUnlocked, levelFromXp } from '../core/save';
import { GameManager } from '../game/GameManager';
import { ensureMapThumb } from '../render/mapRenderer';
import { createBackdrop, titleText } from '../ui/backdrop';
import { Button, C, confirmDialog, fadeIn, goTo, panel, Slider, Toggle, txt } from '../ui/widgets';

// ====================================================================== Endless & Challenge selection
export class ModesScene extends Phaser.Scene {
  private tab: 'endless' | 'challenge' = 'endless';
  private content?: Phaser.GameObjects.Container;
  private tabButtons: Button[] = [];

  constructor() {
    super('Modes');
  }

  create(data: { tab?: 'endless' | 'challenge' }): void {
    fadeIn(this);
    createBackdrop(this, 0.55);
    GameManager.sound.playMusic('menu');
    this.tab = data?.tab ?? 'endless';
    titleText(this, 640, 56, this.tab === 'endless' ? 'ENDLESS SURVIVAL' : 'CHALLENGES', 48);
    this.tabButtons = [
      new Button(this, 520, 120, 220, 46, 'Endless Mode', () => this.switchTab('endless'), { color: 'purple' }),
      new Button(this, 760, 120, 220, 46, 'Challenges', () => this.switchTab('challenge'), { color: 'purple' }),
    ];
    new Button(this, 1200, 50, 120, 44, 'Back', () => goTo(this, 'Menu'), { color: 'dark' });
    this.input.keyboard?.on('keydown-ESC', () => goTo(this, 'Menu'));
    this.render();
  }

  private switchTab(t: 'endless' | 'challenge'): void {
    if (t === this.tab) return;
    this.scene.restart({ tab: t });
  }

  private render(): void {
    this.content?.destroy();
    this.tabButtons[0].setColor(this.tab === 'endless' ? 'gold' : 'dark');
    this.tabButtons[1].setColor(this.tab === 'challenge' ? 'gold' : 'dark');
    const c = this.add.container(0, 0);
    this.content = c;
    const save = GameManager.save;

    if (this.tab === 'endless') {
      c.add(txt(this, 640, 170, 'Survive infinite, ever-stronger waves. Bosses appear every 10 waves. How long can you hold?', 17, C.muted, { origin: 0.5 }));
      MAPS.forEach((m, i) => {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const x = 120 + col * 360 + (row === 1 ? 180 : 0);
        const y = 205 + row * 250;
        const unlocked = isMapUnlocked(save, i);
        c.add(panel(this, x, y, 320, 230, { alpha: 0.92 }));
        const thumb = ensureMapThumb(this, m, m.paths.map((p) => new Path(p)));
        c.add(this.add.image(x + 160, y + 78, thumb).setDisplaySize(288, 120).setAlpha(unlocked ? 1 : 0.35));
        c.add(txt(this, x + 16, y + 144, m.name, 20, C.gold));
        c.add(txt(this, x + 16, y + 170, `Best: wave ${save.endless[m.id] ?? 0}`, 16, C.text));
        if (!unlocked) {
          c.add(this.add.image(x + 160, y + 78, 'ic_lock').setScale(0.8));
          c.add(txt(this, x + 304, y + 196, 'Unlock in campaign', 14, C.muted, { origin: [1, 0.5] }));
        } else {
          c.add(new Button(this, x + 250, y + 196, 120, 40, 'Play', () => goTo(this, 'Game', { mapId: m.id, mode: 'endless' }), { color: 'green' }));
        }
      });
    } else {
      c.add(txt(this, 640, 170, 'Special rules, limited resources and unusual victory conditions.', 17, C.muted, { origin: 0.5 }));
      CHALLENGES.forEach((ch, i) => {
        const m = MAPS.find((mm) => mm.id === ch.mapId)!;
        const unlocked = isMapUnlocked(save, m.index);
        const y = 200 + i * 96;
        c.add(panel(this, 160, y, 960, 84, { alpha: 0.92 }));
        c.add(this.add.image(205, y + 42, save.challenges[ch.id] ? 'ic_trophy' : 'ic_target').setScale(0.7));
        c.add(txt(this, 250, y + 12, ch.name, 22, C.gold));
        c.add(txt(this, 250, y + 42, `${m.name} · ${ch.desc}`, 15, C.text, { wordWrap: { width: 600 } }));
        const rules: string[] = [];
        if (ch.allowedTowers) rules.push(ch.allowedTowers.map((t) => TOWERS[t].short).join('/'));
        c.add(txt(this, 880, y + 14, `+${ch.reward} XP${save.challenges[ch.id] ? ' · Completed' : ''}`, 15, save.challenges[ch.id] ? C.green : C.muted, { origin: [1, 0] }));
        if (unlocked) {
          c.add(new Button(this, 1010, y + 42, 150, 46, 'Attempt', () => goTo(this, 'Game', { mapId: m.id, mode: 'challenge', challengeId: ch.id }), { color: 'green' }));
        } else {
          c.add(this.add.image(1010, y + 42, 'ic_lock').setScale(0.6));
        }
      });
    }
  }
}

// ====================================================================== Settings (overlay)
export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('Settings');
  }

  create(data: { from: string }): void {
    const s = GameManager.settings;
    this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.65).setInteractive();
    panel(this, 340, 110, 600, 500);
    txt(this, 640, 150, 'Settings', 36, C.gold, { origin: 0.5, title: true });

    const rowY = (i: number) => 230 + i * 62;
    txt(this, 390, rowY(0), 'Music volume', 20, C.text, { origin: [0, 0.5] });
    new Slider(this, 620, rowY(0), 200, s.music, (v) => {
      s.music = v;
      GameManager.applyAudioSettings();
    });
    txt(this, 390, rowY(1), 'Sound effects', 20, C.text, { origin: [0, 0.5] });
    new Slider(this, 620, rowY(1), 200, s.sfx, (v) => {
      s.sfx = v;
      GameManager.applyAudioSettings();
      GameManager.sound.play('coin');
    });
    txt(this, 390, rowY(2), 'Mute all audio', 20, C.text, { origin: [0, 0.5] });
    new Toggle(this, 660, rowY(2), s.muted, (v) => {
      s.muted = v;
      GameManager.applyAudioSettings();
    });
    txt(this, 390, rowY(3), 'Damage numbers', 20, C.text, { origin: [0, 0.5] });
    new Toggle(this, 660, rowY(3), s.damageNumbers, (v) => (s.damageNumbers = v));
    txt(this, 390, rowY(4), 'Screen shake', 20, C.text, { origin: [0, 0.5] });
    new Toggle(this, 660, rowY(4), s.screenShake, (v) => (s.screenShake = v));

    new Button(this, 820, rowY(2), 150, 44, 'Fullscreen', () => {
      if (this.scale.isFullscreen) this.scale.stopFullscreen();
      else this.scale.startFullscreen();
    }, { color: 'blue', fontSize: 16 });

    new Button(this, 500, 560, 220, 50, 'Reset Progress', () => {
      confirmDialog(this, 'Reset ALL progress?\nMaps, stars, upgrades, achievements and XP will be erased.\nThis cannot be undone.', () => {
        GameManager.saves.reset();
        this.close(data.from, true);
      }, 30000);
    }, { color: 'red', fontSize: 17 });
    new Button(this, 780, 560, 220, 50, 'Done', () => this.close(data.from), { color: 'green' });
    this.input.keyboard?.on('keydown-ESC', () => this.close(data.from));
  }

  private close(from: string, reset = false): void {
    GameManager.persist();
    this.scene.stop();
    if (reset && from === 'Menu') {
      this.scene.get('Menu').scene.restart();
      return;
    }
    this.scene.resume(from);
  }
}

// ====================================================================== Achievements
export class AchievementsScene extends Phaser.Scene {
  constructor() {
    super('Achievements');
  }

  create(): void {
    fadeIn(this);
    createBackdrop(this, 0.6);
    const save = GameManager.save;
    titleText(this, 640, 52, 'ACHIEVEMENTS', 46);
    const unlocked = ACHIEVEMENTS.filter((a) => save.achievements[a.id] !== undefined).length;
    txt(this, 640, 98, `${unlocked} / ${ACHIEVEMENTS.length} unlocked`, 18, C.muted, { origin: 0.5 });

    ACHIEVEMENTS.forEach((a, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 70 + col * 390;
      const y = 126 + row * 104;
      const done = save.achievements[a.id] !== undefined;
      panel(this, x, y, 370, 92, { alpha: done ? 0.95 : 0.7, border: done ? 0xe3b85c : 0x5a5070, fill: done ? 0x2a2148 : 0x15102a });
      const medal = this.add.circle(x + 48, y + 46, 30, done ? 0x7a5a24 : 0x2a2440).setStrokeStyle(3, done ? 0xffd66b : 0x4a4060);
      void medal;
      this.add.image(x + 48, y + 46, `ic_${a.icon}`).setScale(0.62).setAlpha(done ? 1 : 0.3);
      txt(this, x + 92, y + 16, a.name, 19, done ? C.gold : '#8f86a8');
      txt(this, x + 92, y + 44, a.desc, 14, done ? C.text : '#7d7596', { wordWrap: { width: 260 } });
      txt(this, x + 356, y + 16, `+${a.xp} XP`, 13, done ? C.green : '#6d6586', { origin: [1, 0] });
    });

    const st = save.stats;
    const lv = levelFromXp(save.profile.xp);
    panel(this, 70, 548, 1140, 110, { alpha: 0.9 });
    txt(this, 100, 566, 'Commander Record', 20, C.gold);
    const stats = [
      `Level ${lv.level} (${save.profile.xp} XP)`,
      `Enemies defeated: ${st.totalKills}`,
      `Bosses slain: ${st.bossKills}`,
      `Towers built: ${st.towersBuilt}`,
      `Battles: ${st.gamesWon} won / ${st.gamesPlayed} played`,
      `Gold earned: ${st.goldEarned}`,
    ];
    stats.forEach((s, i) => txt(this, 100 + (i % 3) * 370, 600 + Math.floor(i / 3) * 28, s, 16, C.text));
    new Button(this, 1200, 50, 120, 44, 'Back', () => goTo(this, 'Menu'), { color: 'dark' });
    this.input.keyboard?.on('keydown-ESC', () => goTo(this, 'Menu'));
  }
}

// ====================================================================== Credits
export class CreditsScene extends Phaser.Scene {
  constructor() {
    super('Credits');
  }

  create(): void {
    fadeIn(this);
    createBackdrop(this, 0.6);
    titleText(this, 640, 70, 'CREDITS', 50);
    const lines = [
      ['KINGDOM DEFENDERS: RISE OF THE EMPIRE', C.gold, 26],
      ['An original fantasy tower defense game', C.muted, 18],
      ['', C.text, 10],
      ['Game design, programming, art & audio', C.gold, 20],
      ['Built with Claude (Anthropic)', C.text, 18],
      ['', C.text, 10],
      ['Technology', C.gold, 20],
      ['Phaser 3 · TypeScript · Vite · Vitest · Playwright', C.text, 18],
      ['', C.text, 10],
      ['Art', C.gold, 20],
      ['Every tower, monster, map and icon is drawn procedurally in code', C.text, 18],
      ['Audio', C.gold, 20],
      ['All music and sound effects are synthesised live with the Web Audio API', C.text, 18],
      ['', C.text, 10],
      ['Inspired by the classics of the genre. No third-party assets were used.', C.muted, 16],
      ['Thank you for defending the realm!', C.green, 20],
    ] as const;
    let y = 150;
    for (const [s, color, size] of lines) {
      txt(this, 640, y, s, size, color, { origin: 0.5, title: size >= 26 });
      y += size + 14;
    }
    new Button(this, 640, 660, 200, 50, 'Back', () => goTo(this, 'Menu'), { color: 'dark' });
    this.input.keyboard?.on('keydown-ESC', () => goTo(this, 'Menu'));
  }
}
