import Phaser from 'phaser';

export const FONT_PIXEL = '"Be Vietnam Pro", "Pixelify Sans", "Trebuchet MS", sans-serif';
export const FONT_TITLE = '"Be Vietnam Pro", "Cinzel", Georgia, serif';

export const UI_COLORS = {
  gold: '#f0c56a',
  goldBright: '#ffe39a',
  parchment: '#f1e3bf',
  muted: '#b9ad9a',
  dim: '#7f766c',
  good: '#a8e6a1',
  bad: '#ff8f84',
  blue: '#bfe8ff',
  purple: '#cbb4ff',
  panelFill: 0x15121e,
  panelFill2: 0x1e1829,
  panelBorder: 0xc79a52,
  panelBorderDark: 0x6a4c2e,
};

export const DEPTH_UI = {
  damageOverlay: 40,
  hud: 50,
  hudText: 52,
  touch: 70,
  banner: 80,
  toast: 82,
  blocker: 110,
  panel: 112,
  panelContent: 114,
  button: 116,
  top: 125,
} as const;

export interface TextOptions {
  size?: number;
  color?: string;
  title?: boolean;
  bold?: boolean;
  stroke?: string;
  strokeThickness?: number;
  align?: 'left' | 'center' | 'right';
  wrapWidth?: number;
  lineSpacing?: number;
  depth?: number;
  originX?: number;
  originY?: number;
}

export function addText(scene: Phaser.Scene, x: number, y: number, text: string, opts: TextOptions = {}): Phaser.GameObjects.Text {
  const style: Phaser.Types.GameObjects.Text.TextStyle = {
    fontFamily: opts.title ? FONT_TITLE : FONT_PIXEL,
    fontSize: `${opts.size ?? 10}px`,
    fontStyle: opts.bold || opts.title ? 'bold' : 'normal',
    color: opts.color ?? UI_COLORS.parchment,
    align: opts.align ?? 'left',
    lineSpacing: opts.lineSpacing ?? 1,
  };
  if (opts.stroke) {
    style.stroke = opts.stroke;
    style.strokeThickness = opts.strokeThickness ?? 2;
  }
  if (opts.wrapWidth) {
    style.wordWrap = { width: opts.wrapWidth, useAdvancedWrap: true };
  }
  const t = scene.add.text(x, y, text, style);
  t.setOrigin(opts.originX ?? 0, opts.originY ?? 0);
  if (opts.depth !== undefined) t.setDepth(opts.depth);
  t.setResolution(2);
  return t;
}

export interface PanelStyle {
  fill?: number;
  fillAlpha?: number;
  border?: number;
  borderDark?: number;
  rivets?: boolean;
  innerLine?: boolean;
  shadow?: boolean;
  radius?: number;
}

/** Hand-drawn medieval panel: rounded dark fill, double gold border, corner rivets. */
export function drawPanel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, style: PanelStyle = {}): void {
  const fill = style.fill ?? UI_COLORS.panelFill;
  const fillAlpha = style.fillAlpha ?? 0.94;
  const border = style.border ?? UI_COLORS.panelBorder;
  const borderDark = style.borderDark ?? UI_COLORS.panelBorderDark;
  const r = style.radius ?? 5;

  if (style.shadow !== false) {
    g.fillStyle(0x04030a, 0.5);
    g.fillRoundedRect(x + 2, y + 3, w, h, r);
  }
  // outer dark frame and main fill
  g.fillStyle(0x0a0810, 0.96);
  g.fillRoundedRect(x - 1, y - 1, w + 2, h + 2, r + 1);
  g.fillStyle(fill, fillAlpha);
  g.fillRoundedRect(x, y, w, h, r);
  // subtle top band for parchment depth
  g.fillStyle(0xffffff, 0.045);
  g.fillRoundedRect(x + 2, y + 2, w - 4, Math.min(14, h / 3), Math.max(1, r - 1));
  // double border
  g.lineStyle(2, borderDark, 0.95);
  g.strokeRoundedRect(x, y, w, h, r);
  g.lineStyle(1, border, 0.9);
  g.strokeRoundedRect(x + 2, y + 2, w - 4, h - 4, Math.max(1, r - 2));

  if (style.innerLine !== false) {
    g.lineStyle(1, border, 0.22);
    g.lineBetween(x + 8, y + 6, x + 8 + Math.min(34, w / 4), y + 6);
    g.lineBetween(x + w - 8 - Math.min(34, w / 4), y + h - 6, x + w - 8, y + h - 6);
  }
  if (style.rivets !== false) {
    const pts = [[x + 6, y + 6], [x + w - 6, y + 6], [x + 6, y + h - 6], [x + w - 6, y + h - 6]];
    for (const [px, py] of pts) {
      g.fillStyle(borderDark, 1);
      g.fillRect(px - 1, py - 1, 3, 3);
      g.fillStyle(0xffe09a, 0.85);
      g.fillRect(px, py, 1, 1);
    }
  }
}

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export interface ButtonOptions {
  variant?: ButtonVariant;
  fontSize?: number;
  title?: boolean;
  depth?: number;
  enabled?: boolean;
  selected?: boolean;
  paddingX?: number;
  icon?: { texture: string; frame: number; scale?: number; tint?: number };
}

interface ButtonColors {
  fill: number;
  fillHover: number;
  fillDown: number;
  border: number;
  text: string;
}

const BUTTON_COLORS: Record<ButtonVariant, ButtonColors> = {
  primary: { fill: 0x4b2c2c, fillHover: 0x643c35, fillDown: 0x352020, border: 0xd4a65c, text: '#ffe9bb' },
  secondary: { fill: 0x251f36, fillHover: 0x372e50, fillDown: 0x191524, border: 0x9a7a4a, text: '#f1e3bf' },
  danger: { fill: 0x4a2028, fillHover: 0x642b34, fillDown: 0x33161d, border: 0xd47a66, text: '#ffd7cc' },
  ghost: { fill: 0x14111d, fillHover: 0x262035, fillDown: 0x100d17, border: 0x6f5a40, text: '#e9d6ad' },
};

/**
 * Custom button with a separate invisible hit zone. Clicking, hovering and
 * touch all work; disabled buttons ignore input and draw muted.
 */
export class UiButton {
  readonly container: Phaser.GameObjects.Container;
  private zone: Phaser.GameObjects.Zone;
  private bg: Phaser.GameObjects.Graphics;
  private labelText: Phaser.GameObjects.Text;
  private iconImg?: Phaser.GameObjects.Image;
  private w: number;
  private h: number;
  private opts: ButtonOptions;
  private hovered = false;
  private pressed = false;
  private enabled: boolean;

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, onClick: () => void, opts: ButtonOptions = {}) {
    this.w = w;
    this.h = h;
    this.opts = opts;
    this.enabled = opts.enabled ?? true;

    this.container = scene.add.container(x, y);
    this.container.setDepth(opts.depth ?? DEPTH_UI.button);
    this.bg = scene.add.graphics();
    this.container.add(this.bg);

    let labelX = w / 2;
    if (opts.icon) {
      const iconSize = 18 * (opts.icon.scale ?? 1);
      this.iconImg = scene.add.image(14 + iconSize / 2, h / 2, opts.icon.texture, opts.icon.frame);
      this.iconImg.setDisplaySize(iconSize, iconSize);
      if (opts.icon.tint !== undefined) this.iconImg.setTint(opts.icon.tint);
      this.container.add(this.iconImg);
      labelX = (w + iconSize + 14) / 2 - 2;
    }

    const fontSize = opts.fontSize ?? 10;
    this.labelText = addText(scene, labelX, h / 2, label, {
      size: fontSize,
      title: opts.title,
      color: BUTTON_COLORS[opts.variant ?? 'secondary'].text,
      align: 'center',
    });
    this.labelText.setOrigin(0.5, 0.5);
    this.container.add(this.labelText);

    this.zone = scene.add.zone(x + w / 2, y + h / 2, w, h);
    this.zone.setDepth((opts.depth ?? DEPTH_UI.button) + 1);
    this.zone.setInteractive({ useHandCursor: true });
    this.zone.on('pointerover', () => {
      if (!this.enabled) return;
      this.hovered = true;
      this.redraw();
    });
    this.zone.on('pointerout', () => {
      this.hovered = false;
      this.pressed = false;
      this.redraw();
    });
    this.zone.on('pointerdown', () => {
      if (!this.enabled) return;
      this.pressed = true;
      this.redraw();
    });
    this.zone.on('pointerup', () => {
      if (!this.enabled) return;
      const wasPressed = this.pressed;
      this.pressed = false;
      this.redraw();
      if (wasPressed) onClick();
    });

    this.redraw();
    this.setEnabled(this.enabled);
  }

  private redraw(): void {
    const g = this.bg;
    const w = this.w;
    const h = this.h;
    g.clear();
    if (!this.enabled) {
      g.fillStyle(0x05040a, 0.4).fillRoundedRect(1, 2, w, h - 1, 4);
      g.fillStyle(0x1b1824, 0.96).fillRoundedRect(0, 0, w, h - 1, 4);
      g.lineStyle(2, 0x453b37, 0.95).strokeRoundedRect(0, 0, w, h - 1, 4);
      this.labelText.setColor('#7d746c');
      return;
    }
    const variant = this.opts.variant ?? 'secondary';
    const c = BUTTON_COLORS[variant];
    const selected = this.opts.selected ?? false;
    const fill = this.pressed ? c.fillDown : this.hovered ? c.fillHover : c.fill;
    g.fillStyle(0x05040a, 0.5).fillRoundedRect(1, 2, w, h - 1, 4);
    g.fillStyle(fill, 0.98).fillRoundedRect(0, 0, w, h - 1, 4);
    if (variant === 'primary' || selected) {
      g.fillStyle(0xffffff, 0.07).fillRoundedRect(2, 2, w - 4, Math.max(2, Math.floor(h / 2) - 2), 3);
    } else {
      g.fillStyle(0xffffff, 0.045).fillRoundedRect(2, 2, w - 4, Math.max(2, Math.floor(h / 2) - 2), 3);
    }
    g.lineStyle(2, selected ? 0xffdfa0 : c.border, 0.95).strokeRoundedRect(0, 0, w, h - 1, 4);
    g.lineStyle(1, 0x000000, 0.35).lineBetween(4, h - 3, w - 4, h - 3);
    this.labelText.setColor(c.text);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) this.zone.setInteractive({ useHandCursor: true });
    else {
      this.zone.disableInteractive();
      this.hovered = false;
      this.pressed = false;
    }
    this.redraw();
  }

  setVisible(visible: boolean): void {
    this.container.setVisible(visible);
    this.zone.setVisible(visible);
    if (!visible) this.zone.disableInteractive();
    else if (this.enabled) this.zone.setInteractive({ useHandCursor: true });
  }

  setSelected(selected: boolean): void {
    this.opts.selected = selected;
    if (this.enabled) this.redraw();
  }

  setLabel(label: string): void {
    this.labelText.setText(label);
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  destroy(): void {
    this.zone.destroy();
    this.container.destroy();
  }
}

/** Creates a small keyboard-key cap (e.g. [E], [M], [1]) drawn with graphics + text. */
export function addKeyCap(scene: Phaser.Scene, x: number, y: number, key: string, depth: number): Phaser.GameObjects.Container {
  const w = Math.max(14, key.length * 6 + 6);
  const c = scene.add.container(x, y).setDepth(depth);
  const g = scene.add.graphics();
  g.fillStyle(0x0a0810, 0.9).fillRoundedRect(0, 0, w, 14, 3);
  g.lineStyle(1, 0xc79a52, 0.9).strokeRoundedRect(0, 0, w, 14, 3);
  g.fillStyle(0xffffff, 0.08).fillRect(2, 2, w - 4, 3);
  c.add(g);
  const t = addText(scene, w / 2, 7, key, { size: 8, color: '#ffe9bb' });
  t.setOrigin(0.5, 0.5);
  c.add(t);
  return c;
}

/** A collection of UI objects that are destroyed together (one panel/overlay). */
export class UiLayer {
  readonly scene: Phaser.Scene;
  private objects: Array<{ destroy: () => void }> = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  add<T extends { destroy: () => void }>(obj: T): T {
    this.objects.push(obj);
    return obj;
  }

  get size(): number {
    return this.objects.length;
  }

  destroy(): void {
    for (let i = this.objects.length - 1; i >= 0; i--) {
      const obj = this.objects[i];
      try {
        obj.destroy();
      } catch {
        // The object may already have been destroyed with its parent container.
      }
    }
    this.objects = [];
  }
}

/** Full-screen or rectangular input blocker at modal depth. */
export function addBlocker(layer: UiLayer, x: number, y: number, w: number, h: number, alpha: number, onClick?: () => void): Phaser.GameObjects.Rectangle {
  const rec = layer.scene.add.rectangle(x, y, w, h, 0x05040a, alpha).setOrigin(0, 0).setDepth(DEPTH_UI.blocker);
  rec.setInteractive({ useHandCursor: !!onClick });
  if (onClick) rec.on('pointerdown', onClick);
  layer.add(rec);
  return rec;
}

/** Creates a titled panel background (graphics only). Draw text separately over it. */
export function addPanelBackground(layer: UiLayer, x: number, y: number, w: number, h: number, style?: PanelStyle): Phaser.GameObjects.Graphics {
  const g = layer.scene.add.graphics().setDepth(DEPTH_UI.panel);
  drawPanel(g, x, y, w, h, style);
  layer.add(g);
  return g;
}

/** Keyboard key cap that lives on a layer. */
export function addLayerKeyCap(layer: UiLayer, x: number, y: number, key: string): Phaser.GameObjects.Container {
  const c = addKeyCap(layer.scene, x, y, key, DEPTH_UI.panelContent);
  layer.add(c);
  return c;
}

/** Small icon image helper. */
export function addUiIcon(scene: Phaser.Scene, texture: string, frame: number, x: number, y: number, size = 16, depth: number = DEPTH_UI.panelContent): Phaser.GameObjects.Image {
  return scene.add.image(x, y, texture, frame).setDisplaySize(size, size).setDepth(depth);
}
