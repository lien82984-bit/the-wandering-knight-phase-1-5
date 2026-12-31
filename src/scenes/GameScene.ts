import Phaser from 'phaser';
import { AUTOSAVE_INTERVAL_MS } from '../config/constants';
import { ZONES } from '../data/zones';
import { CameraSystem } from '../systems/CameraSystem';
import { CombatSystem } from '../systems/CombatSystem';
import { EnemySystem, type EnemyEntity } from '../systems/EnemySystem';
import { bus } from '../systems/EventBus';
import { FxSystem } from '../systems/FxSystem';
import { InputSystem, type GameAction } from '../systems/InputSystem';
import { MovementSystem } from '../systems/MovementSystem';
import { PickupSystem } from '../systems/PickupSystem';
import { PlayerSystem } from '../systems/PlayerSystem';
import { QuestSystem } from '../systems/QuestSystem';
import { saveSystem } from '../systems/SaveSystem';
import { settings } from '../systems/SettingsStore';
import { TimeSystem } from '../systems/TimeSystem';
import { WorldState } from '../systems/WorldState';
import { ZoneManager } from '../systems/ZoneManager';
import type { ItemId, PortalDef } from '../types';
import { randomInt } from '../utils/math';
import type { UIScene } from './UIScene';

interface GameSceneData {
  slot?: number;
}

interface WkDebugState {
  zoneId: string;
  player: { x: number; y: number; hp: number; maxHp: number; stamina: number; level: number; xp: number; gold: number; facing: number; state: string; blocking: boolean; invulnerable: boolean };
  enemies: Array<{ id: string; kind: string; state: string; hp: number; x: number; y: number; dead: boolean }>;
  time: { day: number; minutes: number; clock: string; phase: string };
  inventory: Record<string, number>;
  quests: Record<string, string>;
  visitedZones: string[];
  defeatedHere: string[];
  openedChestsHere: string[];
  prompt: string | null;
  transitioning: boolean;
  uiBlocking: boolean;
  lastSaveAt: number;
  lastSaveOk: boolean;
  camera: { scrollX: number; scrollY: number; width: number; height: number };
  world: { width: number; height: number; cols: number; rows: number };
  portals: Array<{ id: string; to: string; x: number; y: number }>;
  skillCooldown: number;
  weaponTier: number;
  armorTier: number;
}

declare global {
  interface Window {
    __WK__?: {
      getState: () => WkDebugState;
      teleport: (x: number, y: number) => void;
      teleportTile: (tx: number, ty: number) => void;
      pressAction: (action: GameAction, down?: boolean) => void;
      joystick: (x: number, y: number, active: boolean) => void;
      usePotion: (kind: 'health' | 'stamina') => boolean;
      save: () => boolean;
      getTileAt: (tx: number, ty: number) => { tile: number; collision: boolean };
      setTime: (minutes: number) => void;
    };
  }
}

export class GameScene extends Phaser.Scene {
  private startSlot = 1;
  worldState!: WorldState;
  timeSystem!: TimeSystem;
  inputSystem!: InputSystem;
  player!: PlayerSystem;
  movement!: MovementSystem;
  fx!: FxSystem;
  pickups!: PickupSystem;
  zoneManager!: ZoneManager;
  enemySystem!: EnemySystem;
  combat!: CombatSystem;
  cameraSystem!: CameraSystem;
  questSystem!: QuestSystem;

  private transitioning = false;
  private autosaveTimer = 0;
  private lastHandledDay = 1;
  private lastSaveAt = 0;
  private lastSaveOk = true;
  private ready = false;
  private unsubscribers: Array<() => void> = [];
  private onPageHide = () => { if (this.ready) this.autoSave('exit'); };
  private onVisibility = () => { if (document.visibilityState === 'hidden' && this.ready) this.autoSave('exit'); };

  constructor() {
    super('game');
  }

  init(data: GameSceneData): void {
    this.startSlot = data?.slot ?? saveSystem.getActiveSlot() ?? 1;
  }

  create(): void {
    const slot = this.startSlot;
    const loaded = WorldState.load(slot);
    if (!loaded) {
      this.scene.start('menu');
      return;
    }
    this.worldState = loaded;
    saveSystem.setActiveSlot(slot);
    this.transitioning = false;
    this.ready = false;
    this.autosaveTimer = 0;
    this.lastSaveAt = 0;
    this.lastSaveOk = true;
    this.unsubscribers = [];

    const world = this.worldState;
    const zoneId = ZONES[world.world.currentZone] ? world.world.currentZone : 'greenfield';
    world.world.currentZone = zoneId;
    world.markZoneVisited(zoneId);

    this.timeSystem = new TimeSystem(world);
    this.lastHandledDay = world.world.day;
    this.inputSystem = new InputSystem(this);
    this.fx = new FxSystem(this);
    this.movement = new MovementSystem();
    this.pickups = new PickupSystem(this, world, this.fx);

    const sp = world.player;
    this.player = new PlayerSystem(this, world, sp.x, sp.y);
    this.questSystem = new QuestSystem(world, (xp) => this.player.addXp(xp, this.time.now));
    this.zoneManager = new ZoneManager(this, world, this.player, this.fx, {
      onPortal: (portal) => this.transitionToPortal(portal),
      onResourceGathered: (item) => this.questSystem.onItemGathered(item),
    });
    this.enemySystem = new EnemySystem(this, world, this.movement, this.fx, (enemy, now) => this.handleEnemyKilled(enemy, now));

    this.zoneManager.loadZone(zoneId);
    const startPos = this.resolveInitialPosition();
    this.player.teleport(startPos.x, startPos.y, sp.facing);

    this.cameraSystem = new CameraSystem(this, this.player.sprite, this.zoneManager.worldWidth, this.zoneManager.worldHeight);
    this.combat = new CombatSystem(this, world, this.player, this.enemySystem, this.fx, this.cameraSystem);
    this.enemySystem.setCombat(this.combat);
    this.cameraSystem.setWorldBounds(this.zoneManager.worldWidth, this.zoneManager.worldHeight);
    this.cameraSystem.follow(this.player.sprite);
    this.cameraSystem.snapTo(this.player.x, this.player.y);

    this.enemySystem.spawnForZone(this.zoneManager.zone, this.zoneManager);
    this.enemySystem.applyQuality(settings.get().quality);
    this.zoneManager.applyQuality(settings.get().quality);
    this.zoneManager.updateLighting(this.timeSystem.getLook(this.zoneManager.zone.environment), this.time.now);

    // ---- events
    this.unsubscribers.push(bus.on('settings:changed', (s) => {
      this.zoneManager.applyQuality(s.quality);
      this.enemySystem.applyQuality(s.quality);
    }));
    this.unsubscribers.push(bus.on('day:changed', ({ day }) => {
      if (day !== this.lastHandledDay) this.onNewDay(day);
    }));
    this.unsubscribers.push(bus.on('player:levelup', ({ level }) => {
      this.fx.spawnRing(this.player.x, this.player.y - 14, 0xffe6a8, 1.4, 620);
      this.fx.spawnText(this.player.x, this.player.y - 58, 'Level Up!', '#ffe278', 15, 32, 1300);
      bus.emit('ui:toast', { text: `Level ${level}! Your maximum HP and Stamina increased.`, tone: 'good' });
    }));
    this.unsubscribers.push(bus.on('ui:blocking-changed', ({ blocking }) => {
      if (blocking) {
        this.inputSystem.releaseAllVirtual();
        this.inputSystem.clearPressed();
        this.combat.resetBlock();
      }
    }));

    this.cameras.main.fadeIn(320, 8, 7, 12);

    this.scene.launch('ui');
    this.ready = true;

    // First-frame announcements after UIScene has subscribed.
    this.time.delayedCall(30, () => {
      if (!this.ready) return;
      const def = this.zoneManager.zone;
      bus.emit('zone:entered', { zoneId: def.id, name: def.name, subtitle: def.subtitle });
      const heroName = this.player.level === 1 ? 'A wandering knight arrives.' : 'The wandering knight returns.';
      bus.emit('ui:toast', { text: heroName, tone: 'info' });
    });

    window.addEventListener('pagehide', this.onPageHide);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.shutdownGame());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.shutdownGame());

    this.installDebugBridge();
  }

  private get uiScene(): UIScene | null {
    const ui = this.scene.get('ui') as UIScene | undefined;
    return ui && ui.sys.isActive() ? ui : null;
  }

  isUiBlocking(): boolean {
    const ui = this.uiScene;
    return ui ? ui.uiManager.isBlocking() : false;
  }

  /* ------------------------------------------------------------- zone flow */
  private resolveInitialPosition(): { x: number; y: number } {
    const def = this.zoneManager.zone;
    const p = this.worldState.player;
    if (Number.isFinite(p.x) && Number.isFinite(p.y) && !this.zoneManager.isSpawnBlocked(p.x, p.y)) {
      return { x: p.x, y: p.y };
    }
    return { x: def.spawn.x * 48, y: def.spawn.y * 48 };
  }

  private transitionToPortal(portal: PortalDef): void {
    if (this.transitioning) return;
    this.transitioning = true;
    this.player.writeToSave(this.worldState);
    this.player.blocking = false;
    this.cameraSystem.fadeOut(200).then(() => {
      if (!this.ready) return;
      this.enterZone(portal.to, portal.toPortal);
      this.autoSave('zone');
      this.time.delayedCall(70, () => {
        if (!this.ready) return;
        this.cameraSystem.fadeIn(260);
        this.transitioning = false;
      });
    });
  }

  /** Loads a zone and places the knight at the matching portal spawn point. */
  private enterZone(zoneId: string, spawnKey: string | null): void {
    const def = ZONES[zoneId];
    if (!def) {
      this.transitioning = false;
      return;
    }
    this.worldState.world.currentZone = zoneId;
    this.worldState.markZoneVisited(zoneId);
    this.zoneManager.loadZone(zoneId);

    const spawn = (spawnKey && def.spawnByPortal?.[spawnKey]) || def.spawn;
    let x = spawn.x * 48;
    let y = spawn.y * 48;
    if (this.zoneManager.isSpawnBlocked(x, y)) {
      x = def.spawn.x * 48;
      y = def.spawn.y * 48;
    }
    this.player.teleport(x, y, 0);
    this.player.blocking = false;
    this.combat.reset();
    this.pickups.clear();

    this.cameraSystem.setWorldBounds(this.zoneManager.worldWidth, this.zoneManager.worldHeight);
    this.cameraSystem.follow(this.player.sprite);
    this.cameraSystem.snapTo(x, y);

    this.enemySystem.spawnForZone(def, this.zoneManager);
    this.zoneManager.updateLighting(this.timeSystem.getLook(def.environment), this.time.now);
    this.questSystem.onZoneVisited(zoneId);
    bus.emit('zone:entered', { zoneId, name: def.name, subtitle: def.subtitle });
  }

  private onNewDay(day: number): void {
    this.lastHandledDay = day;
    if (!this.ready) return;
    // Enemies and resource nodes respawn; opened chests stay empty.
    const zone = this.zoneManager.zone;
    this.zoneManager.refreshForNewDay();
    if (this.zoneManager.isSpawnBlocked(this.player.x, this.player.y)) {
      const spawn = this.zoneManager.zone.spawn;
      this.player.teleport(spawn.x * 48, spawn.y * 48);
      this.cameraSystem.snapTo(this.player.x, this.player.y);
    }
    this.enemySystem.spawnForZone(zone, this.zoneManager);
    this.pickups.clear();
    this.combat.resetBlock();
    this.zoneManager.updateLighting(this.timeSystem.getLook(zone.environment), this.time.now);
    bus.emit('zone:entered', { zoneId: zone.id, name: zone.name, subtitle: `Day ${day} dawns over ${zone.name}` });
    bus.emit('ui:toast', { text: `A new day begins — Day ${day}. Monsters and herbs have returned.`, tone: 'info' });
    this.autoSave('day');
  }

  private handleEnemyKilled(enemy: EnemyEntity, now: number): void {
    const def = enemy.def;
    this.worldState.player.kills += 1;

    // Loot drops: gold pile plus rolled item orbs.
    const gold = randomInt(Math.random, def.goldMin, def.goldMax);
    this.pickups.spawnGold(enemy.x, enemy.y, gold);
    for (const entry of def.loot) {
      if (Math.random() <= entry.chance) {
        const qty = randomInt(Math.random, entry.min, entry.max);
        if (entry.item === 'gold') this.pickups.spawnGold(enemy.x, enemy.y, qty);
        else this.pickups.spawnItem(enemy.x + (Math.random() - 0.5) * 14, enemy.y + (Math.random() - 0.5) * 10, entry.item as ItemId, qty);
      }
    }

    this.player.addXp(def.xp, now);
    this.fx.spawnText(enemy.x, enemy.y - 54, `+${def.xp} XP`, '#c6b4ff', 10, 22, 800);
    this.questSystem.onEnemyKilled(def.kind);
  }

  /* ------------------------------------------------------------------ save */
  autoSave(reason = 'auto'): boolean {
    if (!this.worldState) return false;
    this.player.writeToSave(this.worldState);
    this.worldState.player.zoneId = this.worldState.world.currentZone;
    const ok = saveSystem.save(this.worldState.slot, this.worldState.data);
    this.lastSaveOk = ok;
    if (ok) {
      this.lastSaveAt = Date.now();
      if (reason === 'manual') bus.emit('ui:toast', { text: `Game saved to Slot ${this.worldState.slot}.`, tone: 'good' });
      if (reason === 'zone') bus.emit('ui:toast', { text: 'Journey saved.', tone: 'info' });
    } else {
      bus.emit('ui:toast', { text: 'Save failed: storage is full or unavailable.', tone: 'danger' });
    }
    return ok;
  }

  manualSave(): boolean {
    return this.autoSave('manual');
  }

  /* ------------------------------------------------------- UI-facing actions */
  useQuickSlot(kind: 'health' | 'stamina'): boolean {
    if (!this.ready || this.transitioning || this.player.dead) return false;
    return this.combat.usePotion(kind, this.time.now);
  }

  respawnPlayer(): void {
    if (!this.ready) return;
    const def = ZONES.greenfield;
    this.worldState.world.currentZone = 'greenfield';
    this.worldState.markZoneVisited('greenfield');
    this.zoneManager.loadZone('greenfield');
    const x = def.spawn.x * 48;
    const y = def.spawn.y * 48;
    this.player.revive(x, y, 0.75, this.time.now);
    this.combat.reset();
    this.pickups.clear();
    this.cameraSystem.setWorldBounds(this.zoneManager.worldWidth, this.zoneManager.worldHeight);
    this.cameraSystem.follow(this.player.sprite);
    this.cameraSystem.snapTo(x, y);
    this.enemySystem.spawnForZone(def, this.zoneManager);
    this.zoneManager.updateLighting(this.timeSystem.getLook(def.environment), this.time.now);
    this.cameraSystem.fadeIn(300);
    this.autoSave('respawn');
    bus.emit('zone:entered', { zoneId: def.id, name: def.name, subtitle: 'You wake by the well in Greenfield' });
    bus.emit('ui:toast', { text: 'You rise again in Greenfield. Your gear and gold are safe.', tone: 'good' });
  }

  /** Called by the blacksmith UI after a successful temper or reinforce. */
  onEquipmentUpgraded(itemName: string): void {
    this.fx.spawnRing(this.player.x, this.player.y - 14, 0xffd98a, 1.1, 560);
    this.fx.spawnText(this.player.x, this.player.y - 58, itemName, '#ffe6a8', 12, 32, 1300);
    this.cameraSystem.flash(120, 255, 210, 130);
  }

  returnToMenu(): void {
    if (this.ready) this.autoSave('exit');
    this.ready = false;
    this.scene.stop('ui');
    this.scene.start('menu');
  }

  /* ---------------------------------------------------------------- update */
  update(_time: number, delta: number): void {
    if (!this.ready) return;
    const now = this.time.now;
    const uiBlocking = this.isUiBlocking();
    const simActive = !uiBlocking && !this.transitioning;
    const env = this.zoneManager.zone.environment;

    // Clock runs only while actually playing, never inside menus.
    this.timeSystem.update(delta, simActive && !this.player.dead);

    const look = this.timeSystem.getLook(env);
    const promptActive = simActive && !this.player.dead;
    this.zoneManager.update(now, delta, this.player, this.inputSystem, promptActive, look);
    // A dialogue may have opened during zone interaction; stop the rest of this frame's simulation.
    const stillActive = simActive && !this.isUiBlocking() && !this.transitioning;

    if (stillActive) {
      if (!this.player.dead) {
        if (this.inputSystem.wasPressed('potionHealth')) this.combat.usePotion('health', now);
        if (this.inputSystem.wasPressed('potionStamina')) this.combat.usePotion('stamina', now);
        this.combat.update(now, this.inputSystem, true);
      } else {
        this.combat.resetBlock();
      }
      this.player.update(now, delta, this.inputSystem, this.movement, this.zoneManager, !this.player.dead);
      this.enemySystem.update(now, delta, this.player.x, this.player.y, !this.player.dead);
      this.pickups.update(delta, this.player.x, this.player.y, !this.player.dead);
    } else {
      this.combat.resetBlock();
      if (!this.player.dead) this.player.update(now, delta, this.inputSystem, this.movement, this.zoneManager, false);
    }

    // Autosave while exploring.
    if (simActive && !this.player.dead) {
      this.autosaveTimer += delta;
      if (this.autosaveTimer >= AUTOSAVE_INTERVAL_MS) {
        this.autosaveTimer = 0;
        this.autoSave('auto');
      }
    }
  }

  /* -------------------------------------------------------------- teardown */
  private shutdownGame(): void {
    if (!this.ready && this.unsubscribers.length === 0) return;
    this.ready = false;
    for (const off of this.unsubscribers) off();
    this.unsubscribers = [];
    window.removeEventListener('pagehide', this.onPageHide);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.__WK__ = undefined;
    this.enemySystem?.destroy();
    this.zoneManager?.destroy();
    this.fx?.destroy();
    this.pickups?.clear();
    this.cameraSystem?.destroy();
    this.inputSystem?.destroy();
  }

  /* ------------------------------------------------------------ debug API */
  private installDebugBridge(): void {
    const scene = this;
    window.__WK__ = {
      getState: (): WkDebugState => {
        return {
          zoneId: scene.zoneManager.currentZoneId,
          player: {
            x: scene.player.x, y: scene.player.y, hp: scene.player.hp, maxHp: scene.player.maxHp,
            stamina: scene.player.stamina, level: scene.player.level, xp: scene.player.xp,
            gold: scene.worldState.player.gold, facing: scene.player.facing, state: scene.player.state,
            blocking: scene.player.blocking, invulnerable: scene.player.isInvulnerable,
          },
          enemies: scene.enemySystem.list.map((e) => ({
            id: e.id, kind: e.def.kind, state: e.state, hp: e.hp, x: Math.round(e.x), y: Math.round(e.y), dead: e.dead,
          })),
          time: { day: scene.timeSystem.day, minutes: scene.timeSystem.minutes, clock: scene.timeSystem.clock, phase: scene.timeSystem.phase.id },
          inventory: { ...scene.worldState.world.inventory },
          quests: Object.fromEntries(Object.entries(scene.worldState.world.quests).map(([id, q]) => [id, q.status])),
          visitedZones: [...scene.worldState.world.visitedZones],
          defeatedHere: Object.keys(scene.worldState.zoneState.defeated),
          openedChestsHere: [...scene.worldState.zoneState.chests],
          prompt: scene.zoneManager.currentPrompt,
          transitioning: scene.transitioning,
          uiBlocking: scene.isUiBlocking(),
          lastSaveAt: scene.lastSaveAt,
          lastSaveOk: scene.lastSaveOk,
          camera: {
            scrollX: Math.round(scene.cameras.main.scrollX), scrollY: Math.round(scene.cameras.main.scrollY),
            width: scene.cameras.main.width, height: scene.cameras.main.height,
          },
          world: { width: scene.zoneManager.worldWidth, height: scene.zoneManager.worldHeight, cols: scene.zoneManager.zone.width, rows: scene.zoneManager.zone.height },
          portals: scene.zoneManager.zone.portals.map((p) => ({ id: p.id, to: p.to, x: p.x * 48, y: p.y * 48 })),
          skillCooldown: scene.combat.skillCooldownFraction,
          weaponTier: scene.worldState.player.weaponTier,
          armorTier: scene.worldState.player.armorTier,
        };
      },
      teleport: (x: number, y: number) => {
        scene.player.teleport(x, y);
        scene.cameraSystem.snapTo(x, y);
      },
      teleportTile: (tx: number, ty: number) => {
        const x = tx * 48;
        const y = ty * 48;
        scene.player.teleport(x, y);
        scene.cameraSystem.snapTo(x, y);
      },
      pressAction: (action: GameAction, down = true) => {
        if (down) scene.inputSystem.pressVirtual(action);
        else scene.inputSystem.releaseVirtual(action);
      },
      joystick: (x: number, y: number, active: boolean) => {
        scene.inputSystem.setJoystick(x, y, active);
      },
      usePotion: (kind: 'health' | 'stamina') => scene.useQuickSlot(kind),
      save: () => scene.manualSave(),
      getTileAt: (tx: number, ty: number) => {
        const b = scene.zoneManager.builtZone;
        if (tx < 0 || ty < 0 || tx >= scene.zoneManager.zone.width || ty >= scene.zoneManager.zone.height) return { tile: -1, collision: true };
        return { tile: b.tiles[ty][tx], collision: b.collision[ty][tx] };
      },
      setTime: (minutes: number) => {
        scene.worldState.world.minutes = ((minutes % 1440) + 1440) % 1440;
      },
    };
  }
}

