import Phaser from 'phaser';
import { VIEW_HEIGHT, VIEW_WIDTH } from '../config/constants';
import { settings } from './SettingsStore';

/**
 * Camera rig: smooth follow, world bounds and pixel-perfect rounding.
 * The main camera never shows pixels outside the zone because bounds are set
 * to the exact zone size.
 */
export class CameraSystem {
  private camera: Phaser.Cameras.Scene2D.Camera;

  constructor(scene: Phaser.Scene, target: Phaser.GameObjects.GameObject, worldWidth: number, worldHeight: number) {
    this.camera = scene.cameras.main;
    this.camera.setRoundPixels(true);
    this.camera.setZoom(1);
    this.setWorldBounds(worldWidth, worldHeight);
    this.follow(target);
  }

  follow(target: Phaser.GameObjects.GameObject): void {
    this.camera.startFollow(target, true, 0.11, 0.11);
    this.camera.setDeadzone(24, 18);
    this.camera.setFollowOffset(0, -6);
  }

  setWorldBounds(worldWidth: number, worldHeight: number): void {
    this.camera.setBounds(0, 0, Math.max(VIEW_WIDTH, worldWidth), Math.max(VIEW_HEIGHT, worldHeight));
  }

  /** Snaps the camera so a zone load does not show a long pan. */
  snapTo(x: number, y: number): void {
    this.camera.centerOn(x, y);
  }

  shake(duration = 120, intensity = 0.004): void {
    if (!settings.get().screenShake) return;
    this.camera.shake(duration, intensity, true);
  }

  flash(duration = 120, r = 255, g = 80, b = 80): void {
    this.camera.flash(duration, r, g, b, true);
  }

  fadeOut(duration = 220, color = 0x08070c): Promise<void> {
    return new Promise((resolve) => {
      this.camera.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => resolve());
      this.camera.fadeOut(duration, (color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff);
    });
  }

  fadeIn(duration = 260, color = 0x08070c): Promise<void> {
    return new Promise((resolve) => {
      this.camera.once(Phaser.Cameras.Scene2D.Events.FADE_IN_COMPLETE, () => resolve());
      this.camera.fadeIn(duration, (color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff);
    });
  }

  get main(): Phaser.Cameras.Scene2D.Camera {
    return this.camera;
  }

  destroy(): void {
    this.camera.stopFollow();
  }
}
