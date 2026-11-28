import Phaser from 'phaser';
import { generateTextures } from '../render/textures';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    generateTextures(this);
    const loader = document.getElementById('loader');
    if (loader) {
      loader.classList.add('hidden');
      window.setTimeout(() => loader.remove(), 600);
    }
    this.scene.start('Menu');
  }
}
