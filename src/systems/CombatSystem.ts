import Phaser from 'phaser';
import { ARMOR_TIERS, COMBAT, DIR_ANGLES, DIR_VECTORS, WEAPON_TIERS } from '../config/constants';
import type { EnemySystem } from './EnemySystem';
import { bus } from './EventBus';
import { FxSystem } from './FxSystem';
import type { InputSystem } from './InputSystem';
import type { CameraSystem } from './CameraSystem';
import type { PlayerSystem } from './PlayerSystem';
import type { WorldState } from './WorldState';
import { dirFromVector } from '../utils/math';

export interface PlayerHitResult {
  dealt: number;
  blocked: boolean;
}

/**
 * Real-time action combat.
 *
 * Hitboxes are computed from the knight's facing direction and actual distance
 * to each enemy (a directional arc for normal attacks, a full circle for the
 * Whirlwind skill). Hurtboxes are each enemy's own body radius. Only enemies
 * inside the current hit area are damaged.
 */
export class CombatSystem {
  private scene: Phaser.Scene;
  private world: WorldState;
  private player: PlayerSystem;
  private enemies: EnemySystem;
  private fx: FxSystem;
  private camera: CameraSystem;

  private attackReadyAt = 0;
  private dodgeReadyAt = 0;
  private skillReadyAt = 0;
  private swingResolveAt = 0;
  private swingResolved = true;
  private skillCastAt = 0;
  private combatCooldownNoticeAt = 0;
  private lastBlockTime = 0;

  constructor(scene: Phaser.Scene, world: WorldState, player: PlayerSystem, enemies: EnemySystem, fx: FxSystem, camera: CameraSystem) {
    this.scene = scene;
    this.world = world;
    this.player = player;
    this.enemies = enemies;
    this.fx = fx;
    this.camera = camera;
  }

  get skillCooldownFraction(): number {
    const remaining = this.skillReadyAt - this.scene.time.now;
    return Math.max(0, Math.min(1, remaining / COMBAT.skillCooldownMs));
  }

  get skillRemainingMs(): number {
    return Math.max(0, this.skillReadyAt - this.scene.time.now);
  }

  get isSwingPending(): boolean {
    return !this.swingResolved;
  }

  reset(): void {
    this.attackReadyAt = 0;
    this.dodgeReadyAt = 0;
    this.skillReadyAt = 0;
    this.swingResolved = true;
    this.skillCastAt = 0;
    this.player.blocking = false;
  }

  /** Call when a menu opens so the knight does not keep guarding. */
  resetBlock(): void {
    this.player.blocking = false;
  }

  update(now: number, input: InputSystem, active: boolean): void {
    if (this.player.dead) {
      this.player.blocking = false;
      return;
    }
    if (!active) {
      this.player.blocking = false;
      return;
    }

    // Resolve a pending normal swing at its active frame, even if the input
    // state changes on this frame.
    if (!this.swingResolved && now >= this.swingResolveAt) {
      this.swingResolved = true;
      this.resolveNormalSwing(now);
    }

    const canGuard = now >= this.player.attackUntil && now >= this.player.hurtUntil && !this.player.isDodging && this.player.stamina > 0;
    const wantBlock = input.isDown('block');
    this.player.blocking = wantBlock && canGuard;
    if (this.player.blocking) {
      this.lastBlockTime = now;
    }

    const free = !this.player.blocking && !this.player.isDodging && now >= this.player.hurtUntil;

    if (free && input.wasPressed('dodge') && now >= this.dodgeReadyAt) {
      this.tryDodge(now, input);
    }

    if (free && !this.player.blocking && input.wasPressed('skill') && now >= this.skillReadyAt && now >= this.player.attackUntil - 120) {
      this.trySkill(now);
    }

    if (free && !this.player.blocking && now >= this.attackReadyAt && now >= this.player.attackUntil && input.wasPressed('attack')) {
      this.tryAttack(now, input);
    }
  }

  /* --------------------------------------------------------------- attacks */
  private weaponDamage(): number {
    const tier = WEAPON_TIERS[this.world.player.weaponTier] ?? WEAPON_TIERS[0];
    return tier.damage + (this.player.level - 1) * 1.2;
  }

  private armourReduction(): number {
    const tier = ARMOR_TIERS[this.world.player.armorTier] ?? ARMOR_TIERS[0];
    return tier.reduction;
  }

  private rollDamage(multiplier: number): { damage: number; crit: boolean } {
    const base = this.weaponDamage() * multiplier;
    const variance = 0.92 + Math.random() * 0.16;
    const crit = Math.random() < COMBAT.critChance;
    const damage = base * variance * (crit ? COMBAT.critMultiplier : 1);
    return { damage, crit };
  }

  private tryAttack(now: number, input: InputSystem): void {
    if (!this.player.spendStamina(COMBAT.attackStamina)) {
      this.notifyTired(now);
      return;
    }
    const move = input.getMoveVector();
    if (Math.abs(move.x) + Math.abs(move.y) > 0.1) this.player.faceVector(move.x, move.y);

    this.player.startAttack(now, 310);
    this.attackReadyAt = now + COMBAT.attackCooldownMs;
    this.swingResolveAt = now + COMBAT.attackWindupMs;
    this.swingResolved = false;
  }

  private resolveNormalSwing(now: number): void {
    const player = this.player;
    const fv = DIR_VECTORS[player.facing];
    const angle = DIR_ANGLES[player.facing];
    this.fx.spawnSlash(player.x + fv.x * 12, player.y - 14 + fv.y * 7, angle, 0xfff0c8, 1.0);

    let hits = 0;
    const enemies = this.enemies.getHittable();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const dist = Math.hypot(dx, dy);
      const maxDist = COMBAT.attackRadius + e.def.hurtRadius;
      if (dist > maxDist) continue;
      // Directional arc: very close targets are always hit, otherwise use a dot-product cone.
      let inCone = dist <= 22;
      if (!inCone) {
        const dot = (dx / dist) * fv.x + (dy / dist) * fv.y;
        inCone = dot >= COMBAT.attackMinDot;
      }
      if (!inCone) continue;
      const roll = this.rollDamage(1);
      const killed = this.enemies.damageEnemy(e, roll.damage, player.x, player.y, COMBAT.attackKnockback, roll.crit, now);
      hits++;
      if (killed) hits += 0;
    }

    if (hits > 0) {
      this.camera.shake(80, 0.0035);
      bus.emit('combat:hit', { x: player.x + fv.x * 28, y: player.y - 14 + fv.y * 20, crit: false });
    }
  }

  private trySkill(now: number): void {
    if (!this.player.spendStamina(COMBAT.skillStamina)) {
      this.notifyTired(now);
      return;
    }
    const player = this.player;
    this.player.startAttack(now, 360);
    this.attackReadyAt = now + 480;
    this.skillReadyAt = now + COMBAT.skillCooldownMs;
    this.skillCastAt = now;
    this.swingResolved = true;

    const cx = player.x;
    const cy = player.y - 14;
    const angle = DIR_ANGLES[player.facing];
    this.fx.spawnRing(cx, cy, 0xffe6a8, COMBAT.skillRadius * 2 / 128 * 1.25, 420);
    this.fx.spawnSlash(cx, cy, angle, 0xfff4d0, 1.15);
    this.fx.spawnSlash(cx, cy, angle + Math.PI, 0xffd98a, 1.15);
    this.fx.spawnFlash(cx, cy, 0xffe6a8, 1.3, 220);
    this.camera.shake(170, 0.006);

    const enemies = this.enemies.getHittable();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > COMBAT.skillRadius + e.def.hurtRadius) continue;
      const roll = this.rollDamage(COMBAT.skillMultiplier);
      this.enemies.damageEnemy(e, roll.damage, player.x, player.y, COMBAT.attackKnockback * 1.9, roll.crit, now);
    }
  }

  private tryDodge(now: number, input: InputSystem): void {
    if (!this.player.spendStamina(COMBAT.dodgeStamina)) {
      this.notifyTired(now);
      return;
    }
    const move = input.getMoveVector();
    // Cancel an unresolved swing if the dodge starts before its active frame.
    this.swingResolved = true;
    this.player.startDodge(now, move.x, move.y);
    this.dodgeReadyAt = now + COMBAT.dodgeCooldownMs;
    this.fx.spawnFlash(this.player.x, this.player.y - 14, 0x9fd8ff, 0.65, 240);
  }

  private notifyTired(now: number): void {
    if (now - this.combatCooldownNoticeAt < 600) return;
    this.combatCooldownNoticeAt = now;
    this.fx.spawnText(this.player.x, this.player.y - 48, 'Too tired!', '#ffd08a', 10, 16, 500);
  }

  /* -------------------------------------------------------- incoming hits */
  /**
   * Called by enemies when their attack lands. Applies guard direction,
   * stamina cost, armour and invulnerability frames. Returns the damage dealt.
   */
  hurtPlayer(rawDamage: number, sourceX: number, sourceY: number, now: number, enemyName = ''): number {
    const player = this.player;
    if (player.dead || now < player.invulnUntil) return 0;

    const dx = sourceX - player.x;
    const dy = sourceY - player.y;
    const len = Math.hypot(dx, dy) || 1;
    const fv = DIR_VECTORS[player.facing];
    const dot = (dx / len) * fv.x + (dy / len) * fv.y;
    const facingAttacker = dot > -0.15;

    let blocked = player.blocking && facingAttacker;
    let finalDamage: number;

    if (blocked) {
      if (player.stamina >= COMBAT.blockStaminaCost) {
        player.stamina -= COMBAT.blockStaminaCost;
        player.staminaLockUntil = Math.max(player.staminaLockUntil, now + 650);
        player.facing = dirFromVector(dx, dy, player.facing);
        finalDamage = rawDamage * (1 - COMBAT.blockReduction) - this.armourReduction() * 0.3;
        this.fx.spawnFlash(player.x + fv.x * 14, player.y - 14 + fv.y * 10, 0xbfe8ff, 0.65, 190);
        this.camera.shake(70, 0.003);
      } else {
        // Guard broken: the shield arm gives way.
        blocked = false;
        player.stamina = 0;
        player.staminaLockUntil = now + 900;
        finalDamage = rawDamage * 0.85 - this.armourReduction() * 0.5;
        this.fx.spawnText(player.x, player.y - 48, 'Guard broken!', '#ffb07a', 11, 20, 650);
      }
    } else {
      finalDamage = rawDamage - this.armourReduction();
    }

    finalDamage = Math.max(1, finalDamage);
    const dealt = player.receiveDamage(finalDamage, sourceX, sourceY, now, blocked, 155);
    if (dealt <= 0) return 0;

    if (blocked) {
      this.fx.spawnText(player.x, player.y - 44, 'Blocked', '#bfe8ff', 10, 16, 480);
    } else {
      this.fx.spawnText(player.x, player.y - 48, `-${dealt}`, '#ff8a7a', 13, 22, 650);
      this.camera.shake(130, 0.006);
      this.camera.flash(90, 120, 20, 24);
      this.fx.spawnSlash(player.x, player.y - 14, Math.atan2(dy, dx) + Math.PI, 0xff8a7a, 0.75);
    }
    bus.emit('ui:damage-flash', {});
    void enemyName;
    return dealt;
  }

  /** Applies a consumable quick-slot item. Returns true when it was used. */
  usePotion(kind: 'health' | 'stamina', now: number): boolean {
    const player = this.player;
    if (player.dead) return false;
    if (kind === 'health') {
      if (this.world.countItem('potion_health') <= 0) return false;
      if (player.hp >= player.maxHp) {
        this.fx.spawnText(player.x, player.y - 48, 'Already at full health', '#cfe6f0', 9, 14, 500);
        return false;
      }
      this.world.removeItem('potion_health', 1);
      const healed = player.heal(45);
      this.fx.spawnText(player.x, player.y - 48, `+${healed} HP`, '#98f0a0', 12, 20, 650);
      this.fx.spawnRing(player.x, player.y - 14, 0x98f0a0, 0.55, 340);
    } else {
      if (this.world.countItem('potion_stamina') <= 0) return false;
      if (player.stamina >= player.maxStamina) {
        this.fx.spawnText(player.x, player.y - 48, 'Stamina is full', '#cfe6f0', 9, 14, 500);
        return false;
      }
      this.world.removeItem('potion_stamina', 1);
      const restored = player.restoreStamina(55);
      this.fx.spawnText(player.x, player.y - 48, `+${restored} Stamina`, '#ffe07a', 12, 20, 650);
      this.fx.spawnRing(player.x, player.y - 14, 0xffe07a, 0.55, 340);
    }
    this.lastBlockTime = now;
    return true;
  }

  get debugState() {
    return {
      attackReadyAt: this.attackReadyAt,
      dodgeReadyAt: this.dodgeReadyAt,
      skillReadyAt: this.skillReadyAt,
      swingResolved: this.swingResolved,
      skillCastAt: this.skillCastAt,
      lastBlockTime: this.lastBlockTime,
    };
  }
}
