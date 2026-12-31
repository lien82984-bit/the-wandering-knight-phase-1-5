import Phaser from 'phaser';
import {
  BASE_HP, BASE_STAMINA, COMBAT, DIR_VECTORS, HP_PER_LEVEL, PLAYER_ORIGIN_Y, PLAYER_RADIUS,
  PLAYER_SPEED, STAMINA_PER_LEVEL, XP_BASE, XP_GROWTH,
} from '../config/constants';
import { knightAnim } from '../data/animations';
import type { Direction } from '../types';
import { dirFromVector, xpForLevel } from '../utils/math';
import { bus } from './EventBus';
import { DEPTH } from './FxSystem';
import type { InputSystem } from './InputSystem';
import type { CollisionWorld, MovementSystem } from './MovementSystem';
import type { WorldState } from './WorldState';

export type PlayerActionState = 'idle' | 'walk' | 'attack' | 'dodge' | 'hurt' | 'dead';

/**
 * The wandering knight: stats, stamina, movement, facing, animation and
 * damage/knockback handling. Combat timing (cooldowns, hitboxes) lives in
 * CombatSystem, which calls into this class.
 */
export class PlayerSystem {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly shadow: Phaser.GameObjects.Image;
  private scene: Phaser.Scene;

  facing: Direction = 0;
  state: PlayerActionState = 'idle';
  blocking = false;

  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  level: number;
  xp: number;
  xpNext: number;

  invulnUntil = 0;
  attackUntil = 0;
  dodgeUntil = 0;
  dodgeStart = 0;
  hurtUntil = 0;
  tintUntil = 0;
  staminaLockUntil = 0;

  readonly dodgeDir = { x: 0, y: 1 };
  private knock = { vx: 0, vy: 0, until: 0 };
  private currentAnim = '';
  private stepTimer = 0;

  constructor(scene: Phaser.Scene, world: WorldState, x: number, y: number) {
    this.scene = scene;

    const p = world.player;
    this.facing = p.facing;
    this.maxHp = p.maxHp;
    this.hp = Math.max(1, Math.min(p.hp, p.maxHp));
    this.maxStamina = p.maxStamina;
    this.stamina = Math.max(0, Math.min(p.stamina, p.maxStamina));
    this.level = p.level;
    this.xp = p.xp;
    this.xpNext = xpForLevel(this.level, XP_BASE, XP_GROWTH);

    this.shadow = scene.add.image(x, y + 1, 'fx-shadow').setOrigin(0.5, 0.5).setScale(0.68, 0.72).setAlpha(0.82);
    this.shadow.setDepth(DEPTH.ENTITY_BASE + y - 0.6);

    this.sprite = scene.add.sprite(x, y, 'knight', 0);
    this.sprite.setOrigin(0.5, PLAYER_ORIGIN_Y);
    this.sprite.setDepth(DEPTH.ENTITY_BASE + y);
    this.playAnim(knightAnim('idle', this.facing), true);
    this.syncRender();
  }

  get x(): number {
    return this.sprite.x;
  }

  get y(): number {
    return this.sprite.y;
  }

  get dead(): boolean {
    return this.state === 'dead';
  }

  get isDodging(): boolean {
    return this.scene.time.now < this.dodgeUntil;
  }

  get isInvulnerable(): boolean {
    return this.scene.time.now < this.invulnUntil;
  }

  private playAnim(key: string, force = false): void {
    if (!force && this.currentAnim === key) return;
    this.currentAnim = key;
    this.sprite.play(key, true);
  }

  /* ------------------------------------------------------------ main loop */
  update(now: number, deltaMs: number, input: InputSystem, movement: MovementSystem, collision: CollisionWorld, canControl: boolean): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    const sprite = this.sprite;

    // timers + tint cleanup
    if (this.tintUntil > 0 && now >= this.tintUntil) {
      this.tintUntil = 0;
      if (this.state !== 'dead') sprite.clearTint();
    }
    if (this.state === 'attack' && now >= this.attackUntil) this.state = 'idle';
    if (this.state === 'dodge' && now >= this.dodgeUntil) {
      this.state = 'idle';
      if (now >= this.tintUntil) sprite.clearTint();
    }
    if (this.state === 'hurt' && now >= this.hurtUntil) this.state = 'idle';

    if (this.state === 'dead') {
      this.shadow.setVisible(false);
      return;
    }

    const move = canControl && this.state !== 'hurt' ? input.getMoveVector() : { x: 0, y: 0 };
    const moving = Math.abs(move.x) + Math.abs(move.y) > 0.01;
    let dx = 0;
    let dy = 0;

    // knockback decays quickly; it is applied even while hurt
    if (now < this.knock.until) {
      dx += this.knock.vx * dt;
      dy += this.knock.vy * dt;
      const decay = Math.pow(0.0008, dt);
      this.knock.vx *= decay;
      this.knock.vy *= decay;
    }

    if (this.state === 'dodge' && now < this.dodgeUntil) {
      dx += this.dodgeDir.x * COMBAT.dodgeSpeed * dt;
      dy += this.dodgeDir.y * COMBAT.dodgeSpeed * dt;
    } else if (this.state !== 'hurt' && moving) {
      // Face movement direction unless committed to an attack or guard.
      if (this.state !== 'attack' && !this.blocking) {
        this.facing = dirFromVector(move.x, move.y, this.facing);
      }
      let speed = PLAYER_SPEED;
      if (this.state === 'attack') speed *= 0.42;
      if (this.blocking) speed *= 0.45;
      dx += move.x * speed * dt;
      dy += move.y * speed * dt;
    }

    if (dx !== 0 || dy !== 0) {
      const res = movement.move(collision, this.x, this.y, dx, dy, PLAYER_RADIUS);
      sprite.setPosition(Math.round(res.x), Math.round(res.y));
    }

    // stamina regeneration
    if (now >= this.staminaLockUntil && !this.blocking && this.state !== 'dodge') {
      const rate = this.state === 'attack' ? 7 : 17;
      this.stamina = Math.min(this.maxStamina, this.stamina + rate * dt);
    }

    // animation state selection
    if (this.state === 'attack') {
      this.playAnim(knightAnim('attack', this.facing), true);
    } else if (this.state === 'dodge') {
      this.playAnim(knightAnim('walk', this.facing), true);
    } else if (this.state === 'hurt') {
      this.playAnim(knightAnim('hurt', this.facing), true);
    } else if (moving) {
      this.state = 'walk';
      this.playAnim(knightAnim('walk', this.facing));
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) this.stepTimer = 300;
    } else {
      this.state = 'idle';
      this.playAnim(knightAnim('idle', this.facing));
    }

    this.syncRender();
  }

  private syncRender(): void {
    const sprite = this.sprite;
    sprite.setDepth(DEPTH.ENTITY_BASE + sprite.y);
    this.shadow.setPosition(Math.round(sprite.x), Math.round(sprite.y + 1));
    this.shadow.setDepth(DEPTH.ENTITY_BASE + sprite.y - 0.6);
    this.shadow.setVisible(this.state !== 'dead');
  }

  /* -------------------------------------------------------------- actions */
  faceVector(x: number, y: number): void {
    this.facing = dirFromVector(x, y, this.facing);
  }

  spendStamina(amount: number): boolean {
    if (this.stamina < amount) return false;
    this.stamina -= amount;
    this.staminaLockUntil = this.scene.time.now + 750;
    return true;
  }

  startAttack(now: number, durationMs: number): void {
    this.state = 'attack';
    this.attackUntil = now + durationMs;
    this.blocking = false;
    this.playAnim(knightAnim('attack', this.facing), true);
  }

  startDodge(now: number, dirX: number, dirY: number): void {
    const len = Math.hypot(dirX, dirY);
    if (len > 0.01) {
      this.dodgeDir.x = dirX / len;
      this.dodgeDir.y = dirY / len;
    } else {
      const v = DIR_VECTORS[this.facing];
      this.dodgeDir.x = v.x;
      this.dodgeDir.y = v.y;
    }
    this.facing = dirFromVector(this.dodgeDir.x, this.dodgeDir.y, this.facing);
    this.state = 'dodge';
    this.blocking = false;
    this.dodgeStart = now;
    this.dodgeUntil = now + COMBAT.dodgeDurationMs;
    this.invulnUntil = Math.max(this.invulnUntil, now + COMBAT.dodgeIFramesMs);
    this.tintUntil = now + COMBAT.dodgeDurationMs + 40;
    this.sprite.setTint(0x9fd8ff);
    this.playAnim(knightAnim('walk', this.facing), true);
  }

  /**
   * Applies final damage after block/armour calculations.
   * Returns the damage actually dealt (0 if the hit was avoided by i-frames).
   */
  receiveDamage(amount: number, sourceX: number, sourceY: number, now: number, wasBlocked: boolean, knockback = 150): number {
    if (this.state === 'dead' || now < this.invulnUntil) return 0;
    const dmg = Math.max(1, Math.round(amount));
    this.hp = Math.max(0, this.hp - dmg);
    this.staminaLockUntil = Math.max(this.staminaLockUntil, now + 900);

    const dx = this.x - sourceX;
    const dy = this.y - sourceY;
    const len = Math.hypot(dx, dy) || 1;
    const kb = wasBlocked ? knockback * 0.45 : knockback;
    this.knock.vx = (dx / len) * kb;
    this.knock.vy = (dy / len) * kb;
    this.knock.until = now + (wasBlocked ? 140 : 240);

    if (this.hp <= 0) {
      this.die(now);
      return dmg;
    }

    if (!wasBlocked) {
      this.state = 'hurt';
      this.hurtUntil = now + 250;
      this.attackUntil = 0;
      this.dodgeUntil = 0;
      this.blocking = false;
      this.invulnUntil = now + COMBAT.hitIFramesMs;
      this.tintUntil = now + 190;
      this.sprite.setTint(0xff7d7d);
      this.playAnim(knightAnim('hurt', this.facing), true);
    } else {
      this.invulnUntil = now + 280;
      this.tintUntil = now + 110;
      this.sprite.setTint(0xbfe8ff);
    }
    return dmg;
  }

  die(now: number): void {
    this.hp = 0;
    this.state = 'dead';
    this.blocking = false;
    this.attackUntil = 0;
    this.dodgeUntil = 0;
    this.hurtUntil = 0;
    this.tintUntil = 0;
    this.sprite.clearTint();
    this.playAnim(knightAnim('death', this.facing), true);
    this.shadow.setVisible(false);
    void now;
    bus.emit('ui:player-died', {});
  }

  revive(x: number, y: number, hpFraction = 0.75, now = this.scene.time.now): void {
    this.state = 'idle';
    this.hp = Math.max(1, Math.round(this.maxHp * hpFraction));
    this.stamina = this.maxStamina;
    this.blocking = false;
    this.invulnUntil = now + 1400;
    this.attackUntil = 0;
    this.dodgeUntil = 0;
    this.hurtUntil = 0;
    this.knock.until = 0;
    this.sprite.clearTint().setAlpha(1).setVisible(true);
    this.sprite.setPosition(Math.round(x), Math.round(y));
    this.shadow.setVisible(true);
    this.facing = 0;
    this.playAnim(knightAnim('idle', this.facing), true);
    this.syncRender();
  }

  teleport(x: number, y: number, facing?: Direction): void {
    this.sprite.setPosition(Math.round(x), Math.round(y));
    if (facing !== undefined) {
      this.facing = facing;
      this.playAnim(knightAnim('idle', this.facing), true);
    }
    this.knock.until = 0;
    this.syncRender();
  }

  /* ------------------------------------------------------------ resources */
  heal(amount: number): number {
    if (this.state === 'dead') return 0;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    return this.hp - before;
  }

  restoreStamina(amount: number): number {
    const before = this.stamina;
    this.stamina = Math.min(this.maxStamina, this.stamina + amount);
    return this.stamina - before;
  }

  addXp(amount: number, now: number): void {
    if (amount <= 0) return;
    this.xp += amount;
    let leveled = false;
    while (this.xp >= this.xpNext) {
      this.xp -= this.xpNext;
      this.level += 1;
      this.maxHp += HP_PER_LEVEL;
      this.maxStamina += STAMINA_PER_LEVEL;
      this.hp = this.maxHp;
      this.stamina = this.maxStamina;
      this.xpNext = xpForLevel(this.level, XP_BASE, XP_GROWTH);
      leveled = true;
      bus.emit('player:levelup', { level: this.level });
    }
    if (leveled) {
      void now;
    }
  }

  /** Syncs all persistent fields into the WorldState save record. */
  writeToSave(world: WorldState): void {
    world.syncPlayer({
      x: this.x, y: this.y, facing: this.facing, hp: this.hp, maxHp: this.maxHp,
      stamina: this.stamina, maxStamina: this.maxStamina, level: this.level, xp: this.xp,
    });
  }

  /** Recomputes derived stats if a loaded save has an inconsistent level. */
  static computeBaseHp(level: number): number {
    return BASE_HP + (level - 1) * HP_PER_LEVEL;
  }

  static computeBaseStamina(level: number): number {
    return BASE_STAMINA + (level - 1) * STAMINA_PER_LEVEL;
  }

  getCenterY(): number {
    return this.y - 14;
  }
}
