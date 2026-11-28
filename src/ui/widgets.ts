import Phaser from 'phaser';
import { GameManager } from '../game/GameManager';

export const FONT = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';
export const TITLE_FONT = 'Georgia, "Palatino Linotype", "Times New Roman", serif';

export const C = {
  panel: 0x1b1530,
  panel2: 0x2a2148,
  border: 0xe3b85c,
  borderDark: 0x7a5a24,
  text: '#f8f1dc',
  muted: '#b9add6',
  gold: '#ffd66b',
  green: '#7ee787',
  red: '#ff7b72',
  blue: '#7dd3fc',
};

export function txt(
  scene: Phaser.Scene,
  x: number,
  y: number,
  str: string,
  size = 18,
  color = C.text,
  opts: Partial<Phaser.Types.GameObjects.Text.TextStyle> & { title?: boolean; origin?: number | [number, number] } = {},
): Phaser.GameObjects.Text {
  const { title, origin, ...style } = opts;
  const t = scene.add.text(x, y, str, {
    fontFamily: title ? TITLE_FONT : FONT,
    fontSize: `${size}px`,
    color,
    stroke: '#120c20',
    strokeThickness: Math.max(2, Math.round(size / 6)),
    fontStyle: title ? 'bold' : 'bold',
    ...style,
  });
  t.setShadow(0, Math.max(1, size / 12), 'rgba(0,0,0,0.6)', 2, true, true);
  if (origin !== undefined) {
    if (Array.isArray(origin)) t.setOrigin(origin[0], origin[1]);
    else t.setOrigin(origin);
  }
  return t;
}

/** Draws an ornate rounded panel into a Graphics object. */
export function drawPanel(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { radius?: number; alpha?: number; fill?: number; border?: number; borderWidth?: number; inner?: boolean } = {},
): Phaser.GameObjects.Graphics {
  const r = opts.radius ?? 12;
  const fill = opts.fill ?? C.panel;
  g.fillStyle(0x000000, 0.35);
  g.fillRoundedRect(x + 3, y + 5, w, h, r);
  g.fillStyle(fill, opts.alpha ?? 0.94);
  g.fillRoundedRect(x, y, w, h, r);
  g.fillStyle(0xffffff, 0.05);
  g.fillRoundedRect(x + 3, y + 3, w - 6, Math.min(h / 2, 40), { tl: r - 2, tr: r - 2, bl: 0, br: 0 });
  g.lineStyle(opts.borderWidth ?? 2.5, opts.border ?? C.border, 1);
  g.strokeRoundedRect(x, y, w, h, r);
  if (opts.inner !== false) {
    g.lineStyle(1, C.borderDark, 0.9);
    g.strokeRoundedRect(x + 4, y + 4, w - 8, h - 8, Math.max(2, r - 4));
  }
  return g;
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: Parameters<typeof drawPanel>[5] = {}): Phaser.GameObjects.Graphics {
  return drawPanel(scene.add.graphics(), x, y, w, h, opts);
}

type ButtonColor = 'gold' | 'green' | 'red' | 'blue' | 'dark' | 'purple';
const BTN_COLORS: Record<ButtonColor, [number, number, number]> = {
  gold: [0xc8922e, 0xf2c94c, 0x5c3d0c],
  green: [0x2f8f46, 0x5fd27a, 0x123d1d],
  red: [0xa8322d, 0xf06a5f, 0x4a0f0c],
  blue: [0x2a6fb0, 0x5fb2f0, 0x0f2b4a],
  dark: [0x2a2148, 0x463a75, 0x0e0a1c],
  purple: [0x6b3fb0, 0xa57cf0, 0x261048],
};

export interface ButtonOpts {
  color?: ButtonColor;
  fontSize?: number;
  icon?: string;
  iconScale?: number;
  disabled?: boolean;
  sound?: boolean;
  radius?: number;
}

export class Button extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  icon?: Phaser.GameObjects.Image;
  private enabled = true;
  private color: ButtonColor;
  private hovered = false;
  private textSpace = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly w: number,
    readonly h: number,
    text: string,
    private onClick: () => void,
    private opts: ButtonOpts = {},
  ) {
    super(scene, x, y);
    this.color = opts.color ?? 'gold';
    this.bg = scene.add.graphics();
    this.add(this.bg);
    const fs = opts.fontSize ?? Math.min(22, Math.round(h * 0.42));
    let textX = 0;
    this.textSpace = w - 16;
    if (opts.icon) {
      const iconSize = h * 0.62 * (opts.iconScale ?? 1);
      const ix = text ? -w / 2 + 8 + iconSize / 2 + 4 : 0;
      this.icon = scene.add.image(ix, 0, opts.icon).setDisplaySize(iconSize, iconSize);
      this.add(this.icon);
      if (text) {
        const left = ix + iconSize / 2 + 4;
        textX = (left + w / 2 - 8) / 2;
        this.textSpace = w / 2 - 8 - left;
      }
    }
    this.label = txt(scene, textX, 0, text, fs, C.text, { origin: 0.5 });
    this.add(this.label);
    this.fitLabel();
    this.setSize(w, h);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerover', () => {
      if (!this.enabled) return;
      this.hovered = true;
      this.draw();
      scene.tweens.add({ targets: this, scale: 1.05, duration: 90 });
      GameManager.sound.play('hover');
    });
    this.on('pointerout', () => {
      this.hovered = false;
      this.draw();
      scene.tweens.add({ targets: this, scale: 1, duration: 90 });
    });
    this.on('pointerdown', () => {
      if (!this.enabled) {
        GameManager.sound.play('error');
        return;
      }
      scene.tweens.add({ targets: this, scale: 0.94, duration: 60, yoyo: true });
    });
    this.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      ev?.stopPropagation?.();
      if (!this.enabled) return;
      GameManager.sound.unlock();
      if (opts.sound !== false) GameManager.sound.play('click');
      this.onClick();
    });
    if (opts.disabled) this.enabled = false;
    this.draw();
    scene.add.existing(this);
  }

  private draw(): void {
    const g = this.bg;
    const { w, h } = this;
    const r = this.opts.radius ?? Math.min(14, h / 2.6);
    const [base, light, dark] = BTN_COLORS[this.enabled ? this.color : 'dark'];
    g.clear();
    g.fillStyle(0x000000, 0.4);
    g.fillRoundedRect(-w / 2 + 2, -h / 2 + 4, w, h, r);
    g.fillStyle(dark, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
    g.fillStyle(this.hovered ? light : base, 1);
    g.fillRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 6, r - 1);
    g.fillStyle(0xffffff, this.hovered ? 0.28 : 0.18);
    g.fillRoundedRect(-w / 2 + 5, -h / 2 + 4, w - 10, h * 0.38, { tl: r - 3, tr: r - 3, bl: 4, br: 4 });
    g.lineStyle(2, this.enabled ? 0xfff1c1 : 0x6a5f88, this.enabled ? 0.55 : 0.5);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, r);
    this.label.setAlpha(this.enabled ? 1 : 0.55);
    this.icon?.setAlpha(this.enabled ? 1 : 0.5);
  }

  setEnabled(v: boolean): this {
    if (this.enabled !== v) {
      this.enabled = v;
      this.draw();
    }
    return this;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  private fitLabel(): void {
    this.label.setScale(1);
    if (this.label.width > this.textSpace && this.textSpace > 0) this.label.setScale(this.textSpace / this.label.width);
  }

  setText(s: string): this {
    if (this.label.text !== s) {
      this.label.setText(s);
      this.fitLabel();
    }
    return this;
  }

  setColor(c: ButtonColor): this {
    if (c !== this.color) {
      this.color = c;
      this.draw();
    }
    return this;
  }

  setHandler(fn: () => void): this {
    this.onClick = fn;
    return this;
  }
}

export class Slider extends Phaser.GameObjects.Container {
  private knob: Phaser.GameObjects.Arc;
  private fill: Phaser.GameObjects.Rectangle;
  private valueText: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly trackW: number, value: number, private onChange: (v: number) => void) {
    const w = trackW;
    super(scene, x, y);
    const track = scene.add.rectangle(0, 0, w, 10, 0x0e0a1c).setOrigin(0, 0.5).setStrokeStyle(2, C.borderDark);
    this.fill = scene.add.rectangle(0, 0, w * value, 10, 0xe3b85c).setOrigin(0, 0.5);
    this.knob = scene.add.circle(w * value, 0, 13, 0xf8e7b0).setStrokeStyle(3, 0x7a5a24);
    this.valueText = txt(scene, w + 22, 0, `${Math.round(value * 100)}%`, 16, C.text, { origin: [0, 0.5] });
    this.add([track, this.fill, this.knob, this.valueText]);
    const hit = scene.add.rectangle(w / 2, 0, w + 30, 36, 0xffffff, 0.001).setInteractive({ useHandCursor: true, draggable: true });
    this.add(hit);
    const setFromPointer = (p: Phaser.Input.Pointer) => {
      const local = p.x - (this.x + (this.parentContainer?.x ?? 0));
      const v = Phaser.Math.Clamp(local / w, 0, 1);
      this.setValue(v);
      this.onChange(v);
    };
    hit.on('pointerdown', setFromPointer);
    hit.on('drag', setFromPointer);
    scene.add.existing(this);
  }

  setValue(v: number): void {
    this.knob.x = this.trackW * v;
    this.fill.width = this.trackW * v;
    this.valueText.setText(`${Math.round(v * 100)}%`);
  }
}

export class Toggle extends Phaser.GameObjects.Container {
  private box: Phaser.GameObjects.Graphics;
  constructor(scene: Phaser.Scene, x: number, y: number, private value: boolean, private onChange: (v: boolean) => void) {
    super(scene, x, y);
    this.box = scene.add.graphics();
    this.add(this.box);
    this.setSize(64, 32);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerup', () => {
      this.value = !this.value;
      GameManager.sound.play('click');
      this.draw();
      this.onChange(this.value);
    });
    this.draw();
    scene.add.existing(this);
  }
  private draw(): void {
    const g = this.box;
    g.clear();
    g.fillStyle(this.value ? 0x2f8f46 : 0x2a2148, 1);
    g.fillRoundedRect(-30, -15, 60, 30, 15);
    g.lineStyle(2, 0xe3b85c, 1);
    g.strokeRoundedRect(-30, -15, 60, 30, 15);
    g.fillStyle(0xf8e7b0, 1);
    g.fillCircle(this.value ? 15 : -15, 0, 11);
  }
}

/** Fades the camera in on scene start. */
export function fadeIn(scene: Phaser.Scene, ms = 300): void {
  scene.cameras.main.fadeIn(ms, 10, 7, 20);
}

/** Fades out and then switches scene. */
export function goTo(scene: Phaser.Scene, key: string, data?: object): void {
  scene.input.enabled = false;
  scene.cameras.main.fadeOut(260, 10, 7, 20);
  scene.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
    scene.scene.start(key, data);
  });
}

/** Simple modal confirm dialog. */
export function confirmDialog(scene: Phaser.Scene, message: string, onYes: () => void, depth = 20000): void {
  const layer = scene.add.container(0, 0).setDepth(depth);
  const shade = scene.add.rectangle(640, 360, 1280, 720, 0x000000, 0.6).setInteractive();
  const g = panel(scene, 390, 250, 500, 220);
  const t = txt(scene, 640, 320, message, 20, C.text, { origin: 0.5, align: 'center', wordWrap: { width: 440 } });
  const close = () => layer.destroy();
  const yes = new Button(scene, 540, 420, 160, 52, 'Yes', () => {
    close();
    onYes();
  }, { color: 'red' });
  const no = new Button(scene, 740, 420, 160, 52, 'Cancel', close, { color: 'dark' });
  layer.add([shade, g, t, yes, no]);
}
