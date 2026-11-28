import Phaser from 'phaser';
import { MAPS } from '../core/data/maps';
import { hasProgress, levelFromXp, totalStars } from '../core/save';
import { GameManager } from '../game/GameManager';
import { createBackdrop, titleText } from '../ui/backdrop';
import { Button, C, confirmDialog, fadeIn, goTo, panel, txt } from '../ui/widgets';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    fadeIn(this);
    createBackdrop(this);
    GameManager.sound.playMusic('menu');

    const title = titleText(this, 640, 104, 'KINGDOM DEFENDERS', 74);
    const sub = txt(this, 640, 168, '— RISE OF THE EMPIRE —', 24, '#f4d9ff', { origin: 0.5, title: true });
    this.tweens.add({ targets: title, y: 110, duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    sub.setAlpha(0);
    this.tweens.add({ targets: sub, alpha: 1, duration: 900, delay: 300 });

    // crossed swords emblem
    const emblem = this.add.image(640, 40, 'ic_reinforce').setScale(0.9).setAlpha(0.9);
    this.tweens.add({ targets: emblem, angle: { from: -4, to: 4 }, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const save = GameManager.save;
    const progress = hasProgress(save);

    panel(this, 470, 208, 340, 488, { alpha: 0.82 });
    const items: [string, () => void, 'gold' | 'green' | 'blue' | 'dark' | 'purple', boolean?][] = [
      ['New Game', () => this.newGame(), 'green'],
      ['Continue', () => goTo(this, 'LevelSelect'), 'gold', !progress],
      ['Campaign', () => goTo(this, 'LevelSelect'), 'gold'],
      ['Endless Mode', () => goTo(this, 'Modes', { tab: 'endless' }), 'purple'],
      ['Challenges', () => goTo(this, 'Modes', { tab: 'challenge' }), 'purple'],
      ['Achievements', () => goTo(this, 'Achievements'), 'blue'],
      ['Settings', () => this.openSettings(), 'dark'],
      ['Credits', () => goTo(this, 'Credits'), 'dark'],
    ];
    items.forEach(([label, fn, color, disabled], i) => {
      const b = new Button(this, 640, 252 + i * 56, 280, 48, label, fn, { color, disabled: !!disabled });
      b.setAlpha(0);
      this.tweens.add({ targets: b, alpha: 1, x: { from: 600, to: 640 }, duration: 350, delay: 120 + i * 60, ease: 'Back.easeOut' });
    });

    // profile badge
    const lv = levelFromXp(save.profile.xp);
    panel(this, 20, 604, 270, 92, { alpha: 0.85 });
    this.add.image(62, 650, 'ic_crown').setScale(0.8);
    txt(this, 100, 618, `${save.profile.name}`, 20, C.gold);
    txt(this, 100, 644, `Level ${lv.level}`, 16, C.text);
    const barW = 160;
    this.add.rectangle(100, 674, barW, 10, 0x0e0a1c).setOrigin(0, 0.5).setStrokeStyle(1, 0x7a5a24);
    this.add.rectangle(100, 674, Math.max(2, barW * (lv.current / lv.needed)), 8, 0x5fd2ff).setOrigin(0, 0.5);
    txt(this, 190, 644, `★ ${totalStars(save)}/${MAPS.length * 3}`, 16, C.gold);

    txt(this, 1260, 706, 'v1.0  ·  Keyboard: 1-8 towers · Q W E R spells · Space pause', 13, C.muted, { origin: [1, 1] });

    if (GameManager.saves.recoveredFromCorruption) {
      GameManager.saves.recoveredFromCorruption = false;
      const warn = txt(this, 640, 700, 'Your save file was damaged and has been reset (a backup was kept).', 15, C.red, { origin: 0.5 });
      this.time.delayedCall(6000, () => warn.destroy());
    }

    this.input.keyboard?.on('keydown-ENTER', () => goTo(this, 'LevelSelect'));
  }

  private newGame(): void {
    const start = () => {
      GameManager.save.lastMap = MAPS[0].id;
      GameManager.persist();
      goTo(this, 'Game', { mapId: MAPS[0].id, mode: 'campaign' });
    };
    if (hasProgress(GameManager.save)) {
      confirmDialog(this, 'Start a new campaign?\nAll campaign progress, stars, upgrades and XP will be reset.\n(Settings are kept.)', () => {
        GameManager.saves.reset();
        start();
      });
    } else start();
  }

  private openSettings(): void {
    this.scene.launch('Settings', { from: 'Menu' });
    this.scene.pause();
  }
}
