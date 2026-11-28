import Phaser from 'phaser';
import './style.css';
import { GameManager } from './game/GameManager';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { LevelSelectScene } from './scenes/LevelSelectScene';
import { MenuScene } from './scenes/MenuScene';
import { AchievementsScene, CreditsScene, ModesScene, SettingsScene } from './scenes/MenuScenes';
import { PauseScene, ResultScene } from './scenes/OverlayScenes';

// Browsers only allow audio after a user gesture — unlock on the first interaction.
const unlockAudio = () => GameManager.sound.unlock();
window.addEventListener('pointerdown', unlockAudio, { passive: true });
window.addEventListener('keydown', unlockAudio);
window.addEventListener('touchstart', unlockAudio, { passive: true });

// Save when the tab is hidden or closed.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') GameManager.persist();
});
window.addEventListener('beforeunload', () => GameManager.persist());

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1280,
  height: 720,
  backgroundColor: '#120d22',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: {
    activePointers: 2,
  },
  render: {
    antialias: true,
    roundPixels: false,
    powerPreference: 'high-performance',
  },
  fps: { target: 60 },
  scene: [BootScene, MenuScene, LevelSelectScene, ModesScene, AchievementsScene, CreditsScene, SettingsScene, GameScene, PauseScene, ResultScene],
});

(window as unknown as { __GAME__: Phaser.Game }).__GAME__ = game;
