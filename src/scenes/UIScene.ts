import Phaser from 'phaser';
import { UIManager } from '../systems/UIManager';
import type { GameScene } from './GameScene';

/** Transparent scene rendered above GameScene. Owns all in-game UI through UIManager. */
export class UIScene extends Phaser.Scene {
  uiManager!: UIManager;

  constructor() {
    super('ui');
  }

  create(): void {
    const gameScene = this.scene.get('game') as GameScene;
    this.uiManager = new UIManager(this, gameScene);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.uiManager?.destroy();
    });
  }

  update(time: number, delta: number): void {
    if (this.uiManager) this.uiManager.update(time, delta);
  }
}
