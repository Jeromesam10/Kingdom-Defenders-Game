import Phaser from 'phaser';
import type { SessionResult } from '../core/GameSession';
import { MAPS } from '../core/data/maps';
import { ACHIEVEMENTS } from '../core/data/meta';
import type { MatchRewards } from '../core/save';
import { levelFromXp } from '../core/save';
import { GameManager } from '../game/GameManager';
import { titleText } from '../ui/backdrop';
import { Button, C, confirmDialog, panel, txt } from '../ui/widgets';
import type { GameSceneData } from './GameScene';

function leaveGame(scene: Phaser.Scene, target: string, data?: object): void {
  GameManager.sound.stopMusic();
  scene.scene.stop('Game');
  scene.scene.stop();
  scene.scene.start(target, data);
}

// ====================================================================== Pause
export class PauseScene extends Phaser.Scene {
  constructor() {
    super('Pause');
  }

  create(data: GameSceneData): void {
    this.add.rectangle(640, 360, 1280, 720, 0x05030c, 0.6).setInteractive();
    panel(this, 440, 130, 400, 470);
    titleText(this, 640, 182, 'PAUSED', 44);
    const resume = () => {
      this.scene.stop();
      this.scene.resume('Game');
    };
    new Button(this, 640, 262, 300, 52, 'Resume', resume, { color: 'green', icon: 'ic_play' });
    new Button(this, 640, 326, 300, 52, 'Restart', () => {
      confirmDialog(this, 'Restart this battle?\nCurrent progress in this match will be lost.', () => leaveGame(this, 'Game', data));
    }, { color: 'gold' });
    new Button(this, 640, 390, 300, 52, 'Settings', () => {
      this.scene.launch('Settings', { from: 'Pause' });
      this.scene.pause();
    }, { color: 'blue', icon: 'ic_gear' });
    new Button(this, 640, 454, 300, 52, 'Main Menu', () => {
      confirmDialog(this, 'Quit to the main menu?\nThis battle will be abandoned.', () => leaveGame(this, 'Menu'));
    }, { color: 'red' });
    txt(this, 640, 530, '1-8 build · Q/W/E/R spells · U upgrade · S sell · T target\nF speed · N next wave · Esc cancel · Shift+click build again', 13, C.muted, { origin: 0.5, align: 'center' });
    this.input.keyboard?.on('keydown-ESC', resume);
    this.input.keyboard?.on('keydown-SPACE', resume);
    this.input.keyboard?.on('keydown-P', resume);
  }
}

// ====================================================================== Victory / Defeat
export class ResultScene extends Phaser.Scene {
  constructor() {
    super('Result');
  }

  create(input: { result: SessionResult; rewards: MatchRewards; data: GameSceneData; stats: { kills: number; towers: number } }): void {
    const { result: r, rewards, data } = input;
    const win = r.victory;
    this.add.rectangle(640, 360, 1280, 720, 0x05030c, 0.7).setInteractive();
    panel(this, 330, 40, 620, 650, { border: win ? 0xe3b85c : 0xb04a3a });

    const endless = r.mode === 'endless';
    const title = endless ? 'SURVIVAL ENDED' : win ? 'VICTORY!' : 'DEFEAT';
    const t = titleText(this, 640, 96, title, 58);
    if (!win) t.setTint(0xff9a8a);
    t.setScale(0.3);
    this.tweens.add({ targets: t, scale: 1, duration: 500, ease: 'Back.easeOut' });

    const map = MAPS.find((m) => m.id === r.mapId)!;
    const sub = endless
      ? `${map.name} · Endless`
      : r.challengeId
        ? `Challenge ${win ? 'complete' : 'failed'} · ${map.name}`
        : win
          ? `${map.name} has been defended!`
          : `${map.name} has fallen…`;
    txt(this, 640, 150, sub, 20, C.text, { origin: 0.5 });

    // stars
    let y = 196;
    if (win && r.mode === 'campaign') {
      for (let i = 0; i < 3; i++) {
        const filled = i < r.stars;
        const star = this.add.image(560 + i * 80, y + 10, filled ? 'ic_star' : 'ic_star_empty').setScale(0);
        this.tweens.add({
          targets: star,
          scale: i === 1 ? 1.25 : 1,
          duration: 380,
          delay: 400 + i * 260,
          ease: 'Back.easeOut',
          onStart: () => filled && GameManager.sound.play('coin'),
        });
      }
      y += 70;
    }

    const rows: [string, string][] = endless
      ? [
          ['Waves survived', `${r.wavesCompleted}`],
          ['Best on this map', `${GameManager.save.endless[r.mapId] ?? r.wavesCompleted}${rewards.newBest ? '  (NEW RECORD!)' : ''}`],
          ['Enemies defeated', `${r.kills}`],
          ['Gold earned', `${r.goldEarned}`],
        ]
      : win
        ? [
            ['Waves completed', `${r.wavesCompleted} / ${r.totalWaves}`],
            ['Enemies defeated', `${r.kills}`],
            ['Gold earned', `${r.goldEarned}`],
            ['Lives remaining', `${r.livesLeft} / ${r.maxLives}${r.perfect ? '  · PERFECT!' : ''}`],
            ['Stars awarded', r.mode === 'campaign' ? `${r.stars} / 3` : '—'],
          ]
        : [
            ['Waves survived', `${r.wavesCompleted} / ${r.totalWaves}`],
            ['Enemies defeated', `${r.kills}`],
            ['Gold earned', `${r.goldEarned}`],
          ];
    rows.forEach(([k, v], i) => {
      txt(this, 400, y + i * 32, k, 19, C.muted);
      txt(this, 880, y + i * 32, v, 19, C.text, { origin: [1, 0] });
    });
    y += rows.length * 32 + 10;

    const lv = levelFromXp(GameManager.save.profile.xp);
    txt(this, 400, y, `+${rewards.xp} XP`, 19, C.blue);
    txt(this, 880, y, rewards.levelAfter > rewards.levelBefore ? `LEVEL UP! Level ${lv.level}` : `Level ${lv.level}`, 19, rewards.levelAfter > rewards.levelBefore ? C.gold : C.text, { origin: [1, 0] });
    y += 30;
    this.add.rectangle(400, y + 6, 480, 10, 0x0e0a1c).setOrigin(0, 0.5).setStrokeStyle(1, 0x7a5a24);
    const bar = this.add.rectangle(400, y + 6, 1, 8, 0x5fd2ff).setOrigin(0, 0.5);
    this.tweens.add({ targets: bar, width: Math.max(2, 480 * (lv.current / lv.needed)), duration: 900, delay: 300 });
    y += 28;

    if (win && r.mode === 'campaign' && rewards.newlyCompleted && map.index < MAPS.length - 1) {
      txt(this, 640, y, `New map unlocked: ${MAPS[map.index + 1].name}!`, 17, C.green, { origin: [0.5, 0] });
      y += 28;
    }
    if (win && r.mode === 'campaign' && map.index === MAPS.length - 1) {
      txt(this, 640, y, 'The Ancient Dragon is slain. You are the Hero of Aurelia!', 17, C.green, { origin: [0.5, 0] });
      y += 28;
    }
    if (rewards.achievements.length) {
      const names = rewards.achievements.map((id) => ACHIEVEMENTS.find((a) => a.id === id)?.name ?? id).join(', ');
      txt(this, 640, y, `Achievements unlocked: ${names}`, 15, C.gold, { origin: [0.5, 0], wordWrap: { width: 560 }, align: 'center' });
      GameManager.sound.play('achievement');
    }

    // buttons
    const by = 644;
    const btns: Button[] = [];
    const nextMap = MAPS[map.index + 1];
    if (win && r.mode === 'campaign' && nextMap) {
      btns.push(new Button(this, 0, by, 190, 52, 'Next Level', () => {
        GameManager.save.lastMap = nextMap.id;
        GameManager.persist();
        leaveGame(this, 'Game', { mapId: nextMap.id, mode: 'campaign' });
      }, { color: 'green', fontSize: 19 }));
    }
    btns.push(new Button(this, 0, by, 170, 52, win ? 'Replay' : 'Restart', () => leaveGame(this, 'Game', data), { color: win ? 'gold' : 'green', fontSize: 19 }));
    btns.push(new Button(this, 0, by, 170, 52, endless || r.challengeId ? 'Modes' : 'Return to Map', () => {
      if (endless) leaveGame(this, 'Modes', { tab: 'endless' });
      else if (r.challengeId) leaveGame(this, 'Modes', { tab: 'challenge' });
      else leaveGame(this, 'LevelSelect');
    }, { color: 'blue', fontSize: 17 }));
    btns.push(new Button(this, 0, by, 130, 52, 'Menu', () => leaveGame(this, 'Menu'), { color: 'dark', fontSize: 18 }));
    const total = btns.reduce((s, b) => s + b.w, 0) + (btns.length - 1) * 14;
    let x = 640 - total / 2;
    for (const b of btns) {
      b.x = x + b.w / 2;
      x += b.w + 14;
    }
  }
}
