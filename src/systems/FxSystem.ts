import Phaser from 'phaser';

export const DEPTH = {
  GROUND: -20,
  GROUND_DECOR: 2,
  ENTITY_BASE: 10,
  WEATHER: 915,
  DARKNESS: 900,
  LIGHTS: 908,
  FX: 945,
  LABEL: 890,
} as const;

/**
 * Pooled visual effects. Sprites and text objects are created once in the
 * constructor and reused, so combat never allocates in the update loop.
 */
export class FxSystem {
  private texts: Phaser.GameObjects.Text[] = [];
  private slashes: Phaser.GameObjects.Image[] = [];
  private rings: Phaser.GameObjects.Image[] = [];
  private flashes: Phaser.GameObjects.Image[] = [];
  private textIdx = 0;
  private slashIdx = 0;
  private ringIdx = 0;
  private flashIdx = 0;
  private scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    for (let i = 0; i < 28; i++) {
      const t = scene.add.text(0, 0, '', {
        fontFamily: '"Pixelify Sans", "Trebuchet MS", sans-serif',
        fontSize: '11px',
        color: '#ffffff',
        stroke: '#130f18',
        strokeThickness: 3,
      });
      t.setOrigin(0.5, 0.5).setDepth(DEPTH.FX).setVisible(false);
      this.texts.push(t);
    }
    for (let i = 0; i < 8; i++) {
      const s = scene.add.image(0, 0, 'fx-slash_arc');
      s.setOrigin(0.354, 0.5).setDepth(DEPTH.FX).setVisible(false).setBlendMode(Phaser.BlendModes.ADD);
      this.slashes.push(s);
    }
    for (let i = 0; i < 5; i++) {
      const r = scene.add.image(0, 0, 'fx-ring');
      r.setDepth(DEPTH.FX).setVisible(false).setBlendMode(Phaser.BlendModes.ADD);
      this.rings.push(r);
    }
    for (let i = 0; i < 10; i++) {
      const f = scene.add.image(0, 0, 'fx-flash');
      f.setDepth(DEPTH.FX).setVisible(false).setBlendMode(Phaser.BlendModes.ADD);
      this.flashes.push(f);
    }
  }

  private nextText(): Phaser.GameObjects.Text {
    const t = this.texts[this.textIdx % this.texts.length];
    this.textIdx++;
    return t;
  }

  spawnText(x: number, y: number, message: string, color = '#fff4dc', size = 11, rise = 24, duration = 750): void {
    const t = this.nextText();
    this.scene.tweens.killTweensOf(t);
    t.setText(message);
    t.setStyle({
      fontFamily: '"Pixelify Sans", "Trebuchet MS", sans-serif',
      fontSize: `${size}px`,
      color,
      stroke: '#130f18',
      strokeThickness: 3,
      align: 'center',
    });
    t.setPosition(Math.round(x), Math.round(y));
    t.setAlpha(1).setScale(0.9).setVisible(true);
    this.scene.tweens.add({
      targets: t,
      y: y - rise,
      scale: 1,
      alpha: 0,
      duration,
      ease: 'Cubic.easeOut',
      onComplete: () => t.setVisible(false),
    });
  }

  spawnSlash(x: number, y: number, angle: number, tint = 0xfff0c8, scale = 1): void {
    const s = this.slashes[this.slashIdx % this.slashes.length];
    this.slashIdx++;
    this.scene.tweens.killTweensOf(s);
    s.setPosition(Math.round(x), Math.round(y));
    s.setTint(tint);
    s.setRotation(angle - 0.65);
    s.setScale(scale * 0.82);
    s.setAlpha(0.95).setVisible(true);
    this.scene.tweens.add({
      targets: s,
      rotation: angle + 0.7,
      scale: scale * 1.06,
      alpha: 0,
      duration: 190,
      ease: 'Quad.easeOut',
      onComplete: () => s.setVisible(false),
    });
  }

  spawnRing(x: number, y: number, tint = 0xffe6a8, scaleTo = 1.2, duration = 360): void {
    const r = this.rings[this.ringIdx % this.rings.length];
    this.ringIdx++;
    this.scene.tweens.killTweensOf(r);
    r.setPosition(Math.round(x), Math.round(y)).setTint(tint).setScale(0.35).setAlpha(0.9).setVisible(true);
    this.scene.tweens.add({
      targets: r,
      scale: scaleTo,
      alpha: 0,
      duration,
      ease: 'Cubic.easeOut',
      onComplete: () => r.setVisible(false),
    });
  }

  spawnFlash(x: number, y: number, tint = 0xffe8c0, scale = 0.7, duration = 170): void {
    const f = this.flashes[this.flashIdx % this.flashes.length];
    this.flashIdx++;
    this.scene.tweens.killTweensOf(f);
    f.setPosition(Math.round(x), Math.round(y)).setTint(tint).setScale(scale * 0.5).setAlpha(0.95).setVisible(true);
    this.scene.tweens.add({
      targets: f,
      scale,
      alpha: 0,
      duration,
      ease: 'Quad.easeOut',
      onComplete: () => f.setVisible(false),
    });
  }

  destroy(): void {
    for (const t of this.texts) t.destroy();
    for (const s of this.slashes) s.destroy();
    for (const r of this.rings) r.destroy();
    for (const f of this.flashes) f.destroy();
    this.texts = [];
    this.slashes = [];
    this.rings = [];
    this.flashes = [];
  }
}
