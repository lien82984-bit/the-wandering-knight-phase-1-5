import Phaser from 'phaser';
import { MAX_ACTIVE_AI, VIEW_HEIGHT, VIEW_WIDTH } from '../config/constants';
import { enemyAnim } from '../data/animations';
import { ENEMIES } from '../data/enemies';
import type { EnemyAIState, EnemyDef, EnemySpawn, Quality, ZoneDef } from '../types';
import { clamp } from '../utils/math';
import type { CombatSystem } from './CombatSystem';
import { DEPTH, FxSystem } from './FxSystem';
import type { CollisionWorld, MovementSystem } from './MovementSystem';
import type { WorldState } from './WorldState';

export interface EnemyEntity {
  id: string;
  def: EnemyDef;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  hp: number;
  maxHp: number;
  state: EnemyAIState;
  stateSince: number;
  facingX: number;
  patrolX: number;
  patrolY: number;
  attackReadyAt: number;
  attackHitAt: number;
  attackEndAt: number;
  attackResolved: boolean;
  hurtUntil: number;
  knockVx: number;
  knockVy: number;
  knockUntil: number;
  tintUntil: number;
  dead: boolean;
  alertShown: boolean;
  stuckTime: number;
  wobble: number;
  animKey: string;
  removeTimer?: Phaser.Time.TimerEvent;
}

export type EnemyKilledHandler = (enemy: EnemyEntity, now: number) => void;

/**
 * Enemy manager and finite state machine.
 *
 * States: IDLE -> PATROL -> DETECT -> CHASE -> ATTACK -> RETURN, plus HURT and
 * DEAD. Only enemies near the player run AI, and a quality-dependent budget
 * caps how many can think at once.
 */
export class EnemySystem {
  private scene: Phaser.Scene;
  private world: WorldState;
  private movement: MovementSystem;
  private fx: FxSystem;
  private combat!: CombatSystem;
  private onKilled: EnemyKilledHandler;
  private collision: CollisionWorld = {
    widthPx: 0, heightPx: 0,
    isBlocked: () => true,
    isBlockedStatic: () => true,
  };
  private zoneId = '';
  private enemies: EnemyEntity[] = [];
  private hpGraphics: Phaser.GameObjects.Graphics;
  private activeBudget: number = MAX_ACTIVE_AI.MEDIUM;
  private updateRange = 620;

  constructor(scene: Phaser.Scene, world: WorldState, movement: MovementSystem, fx: FxSystem, onKilled: EnemyKilledHandler) {
    this.scene = scene;
    this.world = world;
    this.movement = movement;
    this.fx = fx;
    this.onKilled = onKilled;
    this.hpGraphics = scene.add.graphics();
    this.hpGraphics.setDepth(DEPTH.LABEL);
  }

  setCombat(combat: CombatSystem): void {
    this.combat = combat;
  }

  applyQuality(quality: Quality): void {
    this.activeBudget = MAX_ACTIVE_AI[quality];
    this.updateRange = quality === 'LOW' ? 480 : quality === 'MEDIUM' ? 620 : 760;
  }

  get list(): readonly EnemyEntity[] {
    return this.enemies;
  }

  get aliveCount(): number {
    let n = 0;
    for (const e of this.enemies) if (!e.dead) n++;
    return n;
  }

  /* ---------------------------------------------------------------- spawn */
  spawnForZone(zone: ZoneDef, collision: CollisionWorld): void {
    this.clear();
    this.collision = collision;
    this.zoneId = zone.id;
    for (const spawn of zone.enemies) {
      if (this.world.isDefeated(zone.id, spawn.id)) continue;
      this.spawnEnemy(spawn);
    }
  }

  private spawnEnemy(spawn: EnemySpawn): void {
    const def = ENEMIES[spawn.kind];
    const x = spawn.x * 48;
    const y = spawn.y * 48;
    const shadowScale = spawn.kind === 'slime' ? [0.48, 0.52] : spawn.kind === 'wolf' ? [0.72, 0.6] : [0.34, 0.38];
    const shadow = this.scene.add.image(x, y, 'fx-shadow').setOrigin(0.5, 0.5).setScale(shadowScale[0], shadowScale[1]).setAlpha(spawn.kind === 'bat' ? 0.45 : 0.72);
    const sprite = this.scene.add.sprite(x, this.renderY(spawn.kind, y), def.sheet, 0);
    sprite.setOrigin(0.5, spawn.kind === 'bat' ? 0.72 : 0.9);
    const e: EnemyEntity = {
      id: spawn.id, def, sprite, shadow, x, y, homeX: x, homeY: y, hp: def.hp, maxHp: def.hp,
      state: 'IDLE', stateSince: this.scene.time.now - Math.random() * 900, facingX: 1,
      patrolX: x, patrolY: y, attackReadyAt: 0, attackHitAt: 0, attackEndAt: 0, attackResolved: true,
      hurtUntil: 0, knockVx: 0, knockVy: 0, knockUntil: 0, tintUntil: 0, dead: false, alertShown: false,
      stuckTime: 0, wobble: Math.random() * 6, animKey: '',
    };
    this.playAnim(e, 'idle', true);
    this.enemies.push(e);
    this.render(e);
  }

  private renderY(kind: EnemyDef['kind'], groundY: number): number {
    return kind === 'bat' ? groundY - 24 : groundY;
  }

  /* --------------------------------------------------------------- update */
  update(now: number, deltaMs: number, playerX: number, playerY: number, playerAlive: boolean): void {
    if (!this.combat) return;
    const dt = Math.min(deltaMs, 50) / 1000;
    const rangeSq = this.updateRange * this.updateRange;
    let active = 0;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.tintUntil > 0 && now >= e.tintUntil) {
        e.tintUntil = 0;
        if (!e.dead) e.sprite.clearTint();
      }
      if (e.dead) continue;
      const dx = playerX - e.x;
      const dy = playerY - e.y;
      const distSq = dx * dx + dy * dy;
      if (distSq > rangeSq) continue;
      const engaged = e.state === 'CHASE' || e.state === 'ATTACK' || e.state === 'HURT' || e.state === 'DETECT';
      if (!engaged && active >= this.activeBudget) continue;
      active++;
      this.updateEnemy(e, now, dt, playerX, playerY, playerAlive, Math.sqrt(distSq));
      this.render(e);
    }

    this.separate(now, dt, playerX, playerY);
    this.drawHealthBars(playerX, playerY);
  }

  private updateEnemy(e: EnemyEntity, now: number, dt: number, px: number, py: number, playerAlive: boolean, dist: number): void {
    const def = e.def;
    const stateAge = now - e.stateSince;

    // knockback from taking damage
    if (now < e.knockUntil) {
      const res = this.movement.move(this.collision, e.x, e.y, e.knockVx * dt, e.knockVy * dt, def.bodyRadius);
      e.x = res.x;
      e.y = res.y;
      const decay = Math.pow(0.0004, dt);
      e.knockVx *= decay;
      e.knockVy *= decay;
    }

    switch (e.state) {
      case 'IDLE': {
        if (playerAlive && dist <= def.detectRange) {
          this.setState(e, 'DETECT', now);
          break;
        }
        if (stateAge > def.idleTime + (this.hashId(e.id) % 800)) {
          this.pickPatrolTarget(e);
          this.setState(e, 'PATROL', now);
          this.playAnim(e, 'move');
        } else {
          this.playAnim(e, 'idle');
        }
        break;
      }
      case 'PATROL': {
        if (playerAlive && dist <= def.detectRange) {
          this.setState(e, 'DETECT', now);
          break;
        }
        const res = this.moveToward(e, e.patrolX, e.patrolY, def.speed, dt, 0);
        this.playAnim(e, 'move');
        if (res.reached || e.stuckTime > 0.55 || stateAge > 5200) {
          e.stuckTime = 0;
          this.setState(e, 'IDLE', now);
        }
        break;
      }
      case 'DETECT': {
        e.facingX = px < e.x ? -1 : 1;
        if (!e.alertShown) {
          e.alertShown = true;
          this.fx.spawnText(e.x, this.renderY(def.kind, e.y) - 36, '!', '#ffe278', 15, 10, 450);
        }
        this.playAnim(e, 'idle');
        if (!playerAlive) {
          this.setState(e, 'RETURN', now);
          break;
        }
        if (dist > def.detectRange * 1.35) {
          this.setState(e, 'IDLE', now);
          e.alertShown = false;
          break;
        }
        if (stateAge >= 300) {
          this.setState(e, 'CHASE', now);
        }
        break;
      }
      case 'CHASE': {
        if (!playerAlive || dist > def.loseRange) {
          this.setState(e, 'RETURN', now);
          break;
        }
        if (now >= e.attackReadyAt && dist <= def.attackRange) {
          this.beginAttack(e, now);
          break;
        }
        const holdRange = def.attackRange * 0.78;
        if (dist > holdRange) {
          const wobble = def.canFly ? Math.sin(e.wobble += dt * 6) * 22 * dt : 0;
          this.moveToward(e, px, py, def.chaseSpeed, dt, wobble);
          this.playAnim(e, 'move');
        } else {
          e.facingX = px < e.x ? -1 : 1;
          this.playAnim(e, 'idle');
        }
        break;
      }
      case 'ATTACK': {
        if (!e.attackResolved && now >= e.attackHitAt) {
          e.attackResolved = true;
          const dx = px - e.x;
          const dy = py - e.y;
          const realDist = Math.hypot(dx, dy);
          if (playerAlive && realDist <= def.attackRadius + 8) {
            this.combat.hurtPlayer(def.damage, e.x, e.y, now, def.name);
          }
        }
        if (e.attackResolved && now >= e.attackEndAt) {
          e.attackReadyAt = now + def.attackCooldown;
          if (playerAlive && dist <= def.loseRange) this.setState(e, 'CHASE', now);
          else this.setState(e, 'RETURN', now);
        }
        break;
      }
      case 'HURT': {
        this.playAnim(e, 'hurt');
        if (now >= e.hurtUntil) {
          if (playerAlive && dist <= def.loseRange + 90) this.setState(e, 'CHASE', now);
          else this.setState(e, 'RETURN', now);
        }
        break;
      }
      case 'RETURN': {
        if (playerAlive && dist <= def.detectRange * 0.62 && e.hp === e.maxHp) {
          this.setState(e, 'DETECT', now);
          e.alertShown = false;
          break;
        }
        const res = this.moveToward(e, e.homeX, e.homeY, def.speed * 1.25, dt, 0);
        this.playAnim(e, 'move');
        if (res.reached || stateAge > 9000) {
          e.x = res.reached ? e.x : e.homeX;
          e.y = res.reached ? e.y : e.homeY;
          e.hp = e.maxHp;
          e.alertShown = false;
          this.setState(e, 'IDLE', now);
        }
        break;
      }
      default:
        break;
    }
  }

  private beginAttack(e: EnemyEntity, now: number): void {
    const def = e.def;
    this.setState(e, 'ATTACK', now);
    e.attackHitAt = now + def.attackWindup;
    e.attackEndAt = now + def.attackWindup + 360;
    e.attackResolved = false;
    this.playAnim(e, 'attack', true);
    // brief red warning pulse during the wind-up
    this.fx.spawnRing(e.x, this.renderY(def.kind, e.y) - 8, 0xff7a62, 0.42, def.attackWindup + 60);
  }

  private setState(e: EnemyEntity, state: EnemyAIState, now: number): void {
    e.state = state;
    e.stateSince = now;
    if (state === 'RETURN') e.stuckTime = 0;
    if (state === 'CHASE') e.alertShown = false;
  }

  private pickPatrolTarget(e: EnemyEntity): void {
    const def = e.def;
    for (let i = 0; i < 6; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = def.patrolRadius * (0.35 + Math.random() * 0.65);
      const tx = e.homeX + Math.cos(angle) * r;
      const ty = e.homeY + Math.sin(angle) * r;
      if (!this.collision.isBlockedStatic(tx, ty, def.bodyRadius + 1)) {
        e.patrolX = tx;
        e.patrolY = ty;
        return;
      }
    }
    e.patrolX = e.homeX;
    e.patrolY = e.homeY;
  }

  private moveToward(e: EnemyEntity, tx: number, ty: number, speed: number, dt: number, wobble: number): { reached: boolean } {
    const dx = tx - e.x;
    const dy = ty - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 5) return { reached: true };
    const ux = dx / dist;
    const uy = dy / dist;
    const wobbleX = -uy * wobble;
    const wobbleY = ux * wobble;
    const step = Math.min(dist, speed * dt);
    const res = this.movement.move(this.collision, e.x, e.y, ux * step + wobbleX, uy * step + wobbleY, e.def.bodyRadius);
    if (res.hitX || res.hitY) e.stuckTime += dt;
    else e.stuckTime = Math.max(0, e.stuckTime - dt * 2);
    e.x = res.x;
    e.y = res.y;
    if (Math.abs(dx) > 3) e.facingX = dx < 0 ? -1 : 1;
    return { reached: false };
  }

  private separate(now: number, dt: number, px: number, py: number): void {
    const n = this.enemies.length;
    for (let i = 0; i < n; i++) {
      const a = this.enemies[i];
      if (a.dead) continue;
      for (let j = i + 1; j < n; j++) {
        const b = this.enemies[j];
        if (b.dead) continue;
        if (Math.abs(a.x - b.x) > 64 || Math.abs(a.y - b.y) > 64) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.def.bodyRadius + b.def.bodyRadius + 2;
        if (dist > 0.001 && dist < minDist) {
          const push = ((minDist - dist) / 2) * Math.min(1, dt * 10);
          const ux = dx / dist;
          const uy = dy / dist;
          const ra = this.movement.move(this.collision, a.x, a.y, -ux * push, -uy * push, a.def.bodyRadius);
          const rb = this.movement.move(this.collision, b.x, b.y, ux * push, uy * push, b.def.bodyRadius);
          a.x = ra.x; a.y = ra.y; b.x = rb.x; b.y = rb.y;
        }
      }
      // do not stand inside the player
      if (a.state === 'CHASE' || a.state === 'IDLE' || a.state === 'PATROL') {
        const dx = a.x - px;
        const dy = a.y - py;
        const dist = Math.hypot(dx, dy);
        const minDist = a.def.bodyRadius + 10;
        if (dist > 0.001 && dist < minDist) {
          const push = (minDist - dist) * Math.min(1, dt * 10);
          const res = this.movement.move(this.collision, a.x, a.y, (dx / dist) * push, (dy / dist) * push, a.def.bodyRadius);
          a.x = res.x;
          a.y = res.y;
        }
      }
    }
    void now;
  }

  private render(e: EnemyEntity): void {
    e.sprite.setPosition(Math.round(e.x), Math.round(this.renderY(e.def.kind, e.y)));
    e.sprite.setFlipX(e.facingX < 0);
    e.sprite.setDepth(DEPTH.ENTITY_BASE + e.y);
    e.shadow.setPosition(Math.round(e.x), Math.round(e.y + 1));
    e.shadow.setDepth(DEPTH.ENTITY_BASE + e.y - 0.6);
  }

  private playAnim(e: EnemyEntity, anim: 'idle' | 'move' | 'attack' | 'hurt' | 'death', force = false): void {
    const key = enemyAnim(e.def.kind, anim);
    if (!force && e.animKey === key) return;
    e.animKey = key;
    e.sprite.play(key, true);
  }

  private hashId(id: string): number {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
    return Math.abs(h);
  }

  /* --------------------------------------------------------------- damage */
  /** Called by CombatSystem when a player hit connects. */
  damageEnemy(e: EnemyEntity, rawDamage: number, fromX: number, fromY: number, knockback: number, crit: boolean, now: number): boolean {
    if (e.dead) return false;
    const dmg = Math.max(1, Math.round(rawDamage));
    e.hp -= dmg;
    e.tintUntil = now + 110;
    e.sprite.setTintFill(0xffe4d4);

    const dx = e.x - fromX;
    const dy = e.y - fromY;
    const len = Math.hypot(dx, dy) || 1;
    e.knockVx = (dx / len) * knockback;
    e.knockVy = (dy / len) * knockback;
    e.knockUntil = now + 170;

    this.fx.spawnText(e.x, this.renderY(e.def.kind, e.y) - 38, crit ? `${dmg}!` : `${dmg}`, crit ? '#ffd45e' : '#fff4dc', crit ? 15 : 12);
    this.fx.spawnFlash(e.x, this.renderY(e.def.kind, e.y) - 10, 0xffe0b0, crit ? 0.75 : 0.5, 150);

    if (e.hp <= 0) {
      this.killEnemy(e, now);
      return true;
    }

    this.setState(e, 'HURT', now);
    e.hurtUntil = now + 220;
    this.playAnim(e, 'hurt', true);
    return false;
  }

  private killEnemy(e: EnemyEntity, now: number): void {
    e.dead = true;
    e.hp = 0;
    this.setState(e, 'DEAD', now);
    e.sprite.clearTint();
    e.shadow.setVisible(false);
    this.playAnim(e, 'death', true);
    this.render(e);
    this.fx.spawnRing(e.x, this.renderY(e.def.kind, e.y) - 6, 0xffe8b0, 0.55, 340);
    this.world.markDefeated(this.zoneId, e.id);
    this.onKilled(e, now);
    e.removeTimer = this.scene.time.delayedCall(1400, () => {
      if (e.sprite.active) e.sprite.destroy();
      if (e.shadow.active) e.shadow.destroy();
    });
  }

  /* ------------------------------------------------------------- HP bars */
  private drawHealthBars(px: number, py: number): void {
    const g = this.hpGraphics;
    g.clear();
    for (const e of this.enemies) {
      if (e.dead || e.hp >= e.maxHp) continue;
      if (Math.abs(e.x - px) > VIEW_WIDTH / 2 + 40 || Math.abs(e.y - py) > VIEW_HEIGHT / 2 + 60) continue;
      const w = 26;
      const x = Math.round(e.x - w / 2);
      const y = Math.round(this.renderY(e.def.kind, e.y) - (e.def.kind === 'bat' ? 30 : 42));
      const ratio = clamp(e.hp / e.maxHp, 0, 1);
      g.fillStyle(0x120f18, 0.82).fillRect(x - 1, y - 1, w + 2, 6);
      g.fillStyle(0x4a2028, 1).fillRect(x, y, w, 4);
      g.fillStyle(e.state === 'ATTACK' ? 0xffb050 : 0xd85a50, 1).fillRect(x, y, Math.max(1, Math.round(w * ratio)), 4);
      g.fillStyle(0xffc8b0, 0.55).fillRect(x, y, Math.max(1, Math.round(w * ratio)), 1);
    }
  }

  /* ---------------------------------------------------------------- query */
  /** Returns every living enemy; CombatSystem filters by hit area. */
  getHittable(): EnemyEntity[] {
    return this.enemies;
  }

  getMinimapPoints(): Array<{ x: number; y: number; aggro: boolean }> {
    const out: Array<{ x: number; y: number; aggro: boolean }> = [];
    for (const e of this.enemies) {
      if (e.dead) continue;
      out.push({ x: e.x, y: e.y, aggro: e.state === 'CHASE' || e.state === 'ATTACK' });
    }
    return out;
  }

  getSpriteForDebug(id: string): EnemyEntity | undefined {
    return this.enemies.find((e) => e.id === id);
  }

  clear(): void {
    for (const e of this.enemies) {
      e.removeTimer?.remove(false);
      e.sprite.destroy();
      e.shadow.destroy();
    }
    this.enemies.length = 0;
    this.hpGraphics.clear();
  }

  destroy(): void {
    this.clear();
    this.hpGraphics.destroy();
  }
}

