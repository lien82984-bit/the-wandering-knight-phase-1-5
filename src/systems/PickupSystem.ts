import Phaser from 'phaser';
import { ITEM_FRAME, ITEMS } from '../data/items';
import type { ItemId } from '../types';
import { DEPTH, FxSystem } from './FxSystem';
import type { WorldState } from './WorldState';

interface Pickup {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  bob: number;
  kind: 'gold' | 'item';
  itemId?: ItemId;
  amount: number;
  sprite: Phaser.GameObjects.Image;
  glow?: Phaser.GameObjects.Image;
}

/**
 * World loot drops: coins and item orbs that scatter, then fly to the player
 * when they are close. Drops are real world objects; they are only added to
 * the inventory once collected.
 */
export class PickupSystem {
  private scene: Phaser.Scene;
  private world: WorldState;
  private fx: FxSystem;
  private pickups: Pickup[] = [];
  private maxPickups = 48;

  constructor(scene: Phaser.Scene, world: WorldState, fx: FxSystem) {
    this.scene = scene;
    this.world = world;
    this.fx = fx;
  }

  spawnGold(x: number, y: number, amount: number): void {
    if (amount <= 0 || this.pickups.length >= this.maxPickups) return;
    // Split larger piles into one to three shiny coins.
    const coins = amount >= 18 ? 3 : amount >= 8 ? 2 : 1;
    let left = amount;
    for (let i = 0; i < coins; i++) {
      const part = i === coins - 1 ? left : Math.max(1, Math.floor(amount / coins));
      left -= part;
      if (part <= 0) continue;
      this.addPickup(x, y, 'gold', part);
    }
  }

  spawnItem(x: number, y: number, itemId: ItemId, qty: number): void {
    if (qty <= 0 || this.pickups.length >= this.maxPickups) return;
    this.addPickup(x, y, 'item', qty, itemId);
  }

  private addPickup(x: number, y: number, kind: 'gold' | 'item', amount: number, itemId?: ItemId): void {
    const angle = Math.random() * Math.PI * 2;
    const speed = 22 + Math.random() * 34;
    const sprite = this.scene.add.image(x, y, 'items');
    if (kind === 'gold') {
      sprite.setTexture('icons', 8);
      sprite.setScale(0.62);
    } else {
      sprite.setTexture('items', ITEM_FRAME[itemId as ItemId]);
      sprite.setScale(0.7);
    }
    sprite.setDepth(DEPTH.ENTITY_BASE + y + 0.6);
    let glow: Phaser.GameObjects.Image | undefined;
    if (kind === 'item') {
      glow = this.scene.add.image(x, y, 'fx-light_core');
      glow.setBlendMode(Phaser.BlendModes.ADD).setTint(itemId === 'ancient_relic' ? 0xffd27a : 0x8fe8ff);
      glow.setAlpha(0.45).setScale(0.28).setDepth(DEPTH.ENTITY_BASE + y + 0.4);
    }
    this.pickups.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.7,
      age: 0, bob: Math.random() * 6, kind, itemId, amount, sprite, glow,
    });
  }

  update(deltaMs: number, playerX: number, playerY: number, playerAlive: boolean): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.age += dt;
      if (p.age < 0.28) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.9;
        p.vy *= 0.9;
      } else if (playerAlive) {
        const dx = playerX - p.x;
        const dy = (playerY - 8) - p.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < 88) {
          const pull = 70 + (1 - dist / 88) * 230;
          p.x += (dx / dist) * pull * dt;
          p.y += (dy / dist) * pull * dt;
        }
        if (dist < 15) {
          this.collect(p);
          this.remove(i);
          continue;
        }
      }
      const bob = Math.sin(p.age * 4 + p.bob) * 1.6;
      p.sprite.setPosition(Math.round(p.x), Math.round(p.y - 5 + bob));
      p.sprite.setDepth(DEPTH.ENTITY_BASE + p.y + 0.6);
      if (p.glow) {
        p.glow.setPosition(Math.round(p.x), Math.round(p.y - 4 + bob));
        p.glow.setDepth(DEPTH.ENTITY_BASE + p.y + 0.4);
      }
    }
  }

  private collect(p: Pickup): void {
    if (p.kind === 'gold') {
      this.world.addGold(p.amount);
      this.fx.spawnText(p.x, p.y - 24, `+${p.amount} gold`, '#ffe08a', 11);
    } else if (p.itemId) {
      this.world.addItem(p.itemId, p.amount);
      this.fx.spawnText(p.x, p.y - 24, `+${p.amount} ${ITEMS[p.itemId].name}`, '#c9f3ff', 10);
    }
  }

  private remove(index: number): void {
    const p = this.pickups[index];
    p.sprite.destroy();
    p.glow?.destroy();
    this.pickups.splice(index, 1);
  }

  clear(): void {
    for (const p of this.pickups) {
      p.sprite.destroy();
      p.glow?.destroy();
    }
    this.pickups.length = 0;
  }

  get count(): number {
    return this.pickups.length;
  }
}
