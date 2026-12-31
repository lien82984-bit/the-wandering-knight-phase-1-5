import Phaser from 'phaser';
import {
  GRASS_COUNT, PARTICLE_SCALE, PLAYER_RADIUS, TILE_SIZE, VIEW_HEIGHT, VIEW_WIDTH,
} from '../config/constants';
import { ITEMS } from '../data/items';
import { ZONES } from '../data/zones';
import type {
  ChestDef, ItemId, NpcDef, PortalDef, Quality, ResourceDef, ZoneDef,
} from '../types';
import { blockedByRects, type CollisionWorld } from './MovementSystem';
import { bus } from './EventBus';
import { DEPTH, FxSystem } from './FxSystem';
import type { InputSystem } from './InputSystem';
import type { PlayerSystem } from './PlayerSystem';
import type { TimeLook } from './TimeSystem';
import type { WorldState } from './WorldState';
import { GRASSY_TILES, FOREST_TILES, WATER_TILES } from '../world/Tiles';
import { buildZoneLayout, type BuiltZone, type Rect } from '../world/ZoneLayout';

interface Halo {
  img: Phaser.GameObjects.Image;
  baseAlpha: number;
  radius: number;
  flicker: boolean;
  phase: number;
  player: boolean;
  always: boolean;
}

interface NpcRuntime {
  def: NpcDef;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  x: number;
  y: number;
  rect: Rect;
}

interface ChestRuntime {
  def: ChestDef;
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  rect: Rect;
  opened: boolean;
}

interface ResourceRuntime {
  def: ResourceDef;
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  rect?: Rect;
  halo?: Phaser.GameObjects.Image;
}

export interface ZoneCallbacks {
  onPortal: (portal: PortalDef) => void;
  onResourceGathered: (item: ItemId) => void;
}

/**
 * Owns everything that exists inside the current zone: tilemap, buildings,
 * props, NPCs, chests, resource nodes, portals, lighting, weather and grass.
 *
 * It is also the CollisionWorld used by MovementSystem and the enemy AI.
 */
export class ZoneManager implements CollisionWorld {
  private scene: Phaser.Scene;
  private world: WorldState;
  private player: PlayerSystem;
  private fx: FxSystem;
  private callbacks: ZoneCallbacks;
  private quality: Quality = 'MEDIUM';

  private built!: BuiltZone;
  private def!: ZoneDef;
  private zoneId = '';
  private tilemap?: Phaser.Tilemaps.Tilemap;
  private layer?: Phaser.Tilemaps.TilemapLayer;
  private waterTiles: Array<{ x: number; y: number; base: number }> = [];
  private waterPhase = 0;
  private waterTimer = 0;

  private propSprites: Phaser.GameObjects.Image[] = [];
  private swaying: Phaser.GameObjects.Image[] = [];
  private npcs: NpcRuntime[] = [];
  private chests: ChestRuntime[] = [];
  private resources: ResourceRuntime[] = [];
  private dynamicRects: Rect[] = [];
  private lights: Halo[] = [];
  private playerLight?: Phaser.GameObjects.Image;
  private portalHalos: Array<{ img: Phaser.GameObjects.Image; baseX: number; baseY: number; phase: number }> = [];

  private weatherEmitters: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private fireflies: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private fireflyShouldEmit = false;
  private grassSprites: Phaser.GameObjects.Image[] = [];

  private darkness: Phaser.GameObjects.Rectangle;
  private lastLook: TimeLook | null = null;

  // prompt / interaction cache
  private promptLabel: string | null = null;
  private promptCheckAt = 0;
  private interactCooldownUntil = 0;
  private currentNpc: NpcRuntime | null = null;
  private currentChest: ChestRuntime | null = null;
  private currentResource: ResourceRuntime | null = null;
  private portalCooldownUntil = 0;
  private landmarkCheckAt = 0;

  constructor(scene: Phaser.Scene, world: WorldState, player: PlayerSystem, fx: FxSystem, callbacks: ZoneCallbacks) {
    this.scene = scene;
    this.world = world;
    this.player = player;
    this.fx = fx;
    this.callbacks = callbacks;

    this.darkness = scene.add.rectangle(0, 0, VIEW_WIDTH, VIEW_HEIGHT, 0xffffff, 1);
    this.darkness.setOrigin(0, 0).setScrollFactor(0).setDepth(DEPTH.DARKNESS).setBlendMode(Phaser.BlendModes.MULTIPLY);
  }

  /* ------------------------------------------------------ collision world */
  get worldWidth(): number {
    return this.def ? this.def.width * TILE_SIZE : VIEW_WIDTH;
  }

  get worldHeight(): number {
    return this.def ? this.def.height * TILE_SIZE : VIEW_HEIGHT;
  }

  get widthPx(): number {
    return this.worldWidth;
  }

  get heightPx(): number {
    return this.worldHeight;
  }

  get zone(): ZoneDef {
    return this.def;
  }

  get builtZone(): BuiltZone {
    return this.built;
  }

  get currentZoneId(): string {
    return this.zoneId;
  }

  get currentPrompt(): string | null {
    return this.promptLabel;
  }

  isBlocked(x: number, y: number, radius: number): boolean {
    if (x - radius < 0 || y - radius < 0 || x + radius > this.worldWidth || y + radius > this.worldHeight) return true;
    if (this.isBlockedStatic(x, y, radius)) return true;
    return blockedByRects(x, y, radius, this.dynamicRects);
  }

  isBlockedStatic(x: number, y: number, radius: number): boolean {
    if (!this.built) return true;
    const collision = this.built.collision;
    const tx0 = Math.floor((x - radius) / TILE_SIZE);
    const tx1 = Math.floor((x + radius) / TILE_SIZE);
    const ty0 = Math.floor((y - radius) / TILE_SIZE);
    const ty1 = Math.floor((y + radius) / TILE_SIZE);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (tx < 0 || ty < 0 || tx >= this.def.width || ty >= this.def.height) return true;
        if (collision[ty][tx]) {
          // confirm with a circle-vs-cell test so corners are smooth
          const cx = Math.max(tx * TILE_SIZE, Math.min(x, (tx + 1) * TILE_SIZE));
          const cy = Math.max(ty * TILE_SIZE, Math.min(y, (ty + 1) * TILE_SIZE));
          const dx = x - cx;
          const dy = y - cy;
          if (dx * dx + dy * dy < radius * radius) return true;
        }
      }
    }
    return blockedByRects(x, y, radius, this.built.staticRects);
  }

  /* ----------------------------------------------------------- zone loading */
  loadZone(zoneId: string): void {
    const def = ZONES[zoneId];
    if (!def) throw new Error(`Unknown zone: ${zoneId}`);
    this.cleanupZone();
    this.zoneId = zoneId;
    this.built = buildZoneLayout(zoneId);
    this.def = def;
    this.promptLabel = null;
    this.currentNpc = null;
    this.currentChest = null;
    this.currentResource = null;

    // ----- tilemap
    const map = this.scene.make.tilemap({ data: this.built.tiles, tileWidth: TILE_SIZE, tileHeight: TILE_SIZE });
    const tileset = map.addTilesetImage('terrain', 'terrain', TILE_SIZE, TILE_SIZE, 0, 0, 0);
    if (!tileset) throw new Error('Terrain tileset is missing');
    const layer = map.createLayer(0, tileset, 0, 0);
    if (!layer) throw new Error('Could not create terrain layer');
    layer.setDepth(DEPTH.GROUND);
    this.tilemap = map;
    this.layer = layer;
    this.waterTiles = this.built.waterTiles
      .map((w, i) => ({ x: w.x, y: w.y, base: i % 3 }))
      .filter((w) => WATER_TILES.includes(this.built.tiles[w.y][w.x]));
    this.waterPhase = 0;
    this.waterTimer = 0;

    // ----- static props
    let swayBudget = this.quality === 'HIGH' ? 26 : this.quality === 'MEDIUM' ? 12 : 0;
    this.built.props.forEach((p, index) => {
      const img = this.scene.add.image(p.px, p.py, `prop-${p.kind}`);
      img.setOrigin(0.5, 1);
      if (p.flip) img.setFlipX(true);
      img.setDepth(DEPTH.ENTITY_BASE + p.py - 0.15);
      this.propSprites.push(img);

      const isTree = p.kind === 'tree_oak' || p.kind === 'tree_oak_2' || p.kind === 'tree_pine' || p.kind === 'tree_pine_2' || p.kind === 'tree_ancient';
      if (isTree && swayBudget > 0 && (p.sway || index % 3 === 0)) {
        swayBudget--;
        this.swaying.push(img);
        this.scene.tweens.add({
          targets: img,
          angle: { from: -0.8, to: 0.8 },
          duration: 1900 + ((index * 137) % 900),
          delay: (index * 83) % 1600,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      }
      if (p.light) {
        const offsetY = p.kind === 'torch' ? 46 : p.kind === 'campfire' ? 20 : p.kind === 'crystal_small' ? 18 : 24;
        this.addHalo(p.px, p.py - offsetY, p.light.color, p.light.radius, p.light.alpha, p.light.flicker ?? false, false, false);
      }
    });

    // ----- buildings + window light
    for (const b of this.built.buildings) {
      const img = this.scene.add.image(b.px, b.py, `prop-${b.kind}`);
      img.setOrigin(0.5, 1).setDepth(DEPTH.ENTITY_BASE + b.py - 0.2);
      this.propSprites.push(img);
      if (b.kind === 'inn') {
        this.addHalo(b.px, b.py - 86, 0xffc878, 190, 0.5, true, false, false);
        this.addHalo(b.px, b.py - 30, 0xffc070, 110, 0.42, false, false, false);
      } else if (b.kind === 'forge') {
        this.addHalo(b.px + 10, b.py - 66, 0xff8a3c, 190, 0.72, true, false, false);
      } else {
        this.addHalo(b.px, b.py - 64, 0xffc470, 130, 0.42, false, false, false);
      }
    }

    // ----- NPCs
    for (const npc of def.npcs) {
      const x = npc.x * TILE_SIZE;
      const y = npc.y * TILE_SIZE;
      const shadow = this.scene.add.image(x, y + 1, 'fx-shadow').setScale(0.55, 0.55).setAlpha(0.7);
      shadow.setDepth(DEPTH.ENTITY_BASE + y - 0.6);
      const sprite = this.scene.add.sprite(x, y, npc.sprite, 0).setOrigin(0.5, 0.875);
      sprite.setDepth(DEPTH.ENTITY_BASE + y);
      const idleKey = `${npc.sprite}-idle`;
      if (this.scene.anims.exists(idleKey)) sprite.play(idleKey);
      const label = this.scene.add.text(x, y - 50, npc.name, {
        fontFamily: '"Pixelify Sans", "Trebuchet MS", sans-serif',
        fontSize: '9px',
        color: '#ffe9b8',
        stroke: '#130f18',
        strokeThickness: 3,
      }).setOrigin(0.5, 1).setDepth(DEPTH.LABEL);
      this.npcs.push({
        def: npc, sprite, shadow, label, x, y,
        rect: { x: x - 11, y: y - 12, w: 22, h: 14 },
      });
    }

    // ----- chests
    for (const chest of def.chests) {
      const x = chest.x * TILE_SIZE;
      const y = chest.y * TILE_SIZE;
      const opened = this.world.isChestOpened(zoneId, chest.id);
      const sprite = this.scene.add.image(x, y, opened ? 'prop-chest_open' : 'prop-chest').setOrigin(0.5, 1);
      sprite.setDepth(DEPTH.ENTITY_BASE + y);
      this.propSprites.push(sprite);
      this.chests.push({
        def: chest, sprite, x, y, opened,
        rect: { x: x - 17, y: y - 16, w: 34, h: 14 },
      });
    }

    // ----- resource nodes (skip ones gathered today)
    for (const res of def.resources) {
      if (this.world.isGathered(zoneId, res.id)) continue;
      const x = res.x * TILE_SIZE;
      const y = res.y * TILE_SIZE;
      let sprite: Phaser.GameObjects.Image;
      if (res.kind === 'herb') {
        sprite = this.scene.add.image(x, y, 'prop-herb').setOrigin(0.5, 0.95);
      } else if (res.kind === 'iron_node') {
        sprite = this.scene.add.image(x, y, 'prop-iron_node').setOrigin(0.5, 1);
      } else {
        sprite = this.scene.add.image(x, y, 'prop-crystal_small').setOrigin(0.5, 1).setScale(1.2);
      }
      sprite.setDepth(DEPTH.ENTITY_BASE + y);
      this.propSprites.push(sprite);
      let halo: Phaser.GameObjects.Image | undefined;
      if (res.kind === 'crystal') {
        halo = this.scene.add.image(x, y - 26, 'fx-light_core').setBlendMode(Phaser.BlendModes.ADD).setTint(0x7fdcff).setAlpha(0.3).setScale(0.55).setDepth(DEPTH.ENTITY_BASE + y + 1);
        this.propSprites.push(halo);
      }
      const runtime: ResourceRuntime = {
        def: res, sprite, x, y, halo,
        rect: res.kind === 'herb' ? undefined : { x: x - 13, y: y - 15, w: 26, h: 15 },
      };
      this.resources.push(runtime);
    }

    // ----- portal glow halos
    for (const portal of def.portals) {
      const px = portal.x * TILE_SIZE;
      const py = portal.y * TILE_SIZE;
      const glow = this.scene.add.image(px, py - 4, 'fx-light_core').setBlendMode(Phaser.BlendModes.ADD).setTint(0x8fdcff).setDepth(DEPTH.LIGHTS);
      glow.setAlpha(0.36).setScale(1.25);
      this.portalHalos.push({ img: glow, baseX: px, baseY: py - 4, phase: px * 0.01 });
    }

    // ----- player lantern halo
    this.playerLight = this.scene.add.image(this.player.x, this.player.y - 16, 'fx-light_radial');
    this.playerLight.setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd8a4).setDepth(DEPTH.LIGHTS).setScale(1.2);
    this.addHalo(0, 0, 0xffd8a4, 150, 0.36, true, true, false, this.playerLight);

    this.rebuildDynamicRects();
    this.setupWeather();
    this.setupGrass();

    // Lighting is applied immediately so the first frame is never bright white in a dark zone.
    if (this.lastLook) this.updateLighting(this.lastLook, this.scene.time.now);
  }

  private cleanupZone(): void {
    for (const img of this.grassSprites) {
      this.scene.tweens.killTweensOf(img);
      img.destroy();
    }
    this.grassSprites = [];
    for (const img of this.swaying) this.scene.tweens.killTweensOf(img);
    this.swaying = [];
    for (const e of this.weatherEmitters) e.destroy();
    this.weatherEmitters = [];
    this.fireflies = null;
    for (const img of this.propSprites) img.destroy();
    this.propSprites = [];
    for (const n of this.npcs) {
      n.sprite.destroy();
      n.shadow.destroy();
      n.label.destroy();
    }
    this.npcs = [];
    this.chests = [];
    this.resources = [];
    for (const h of this.lights) h.img.destroy();
    this.lights = [];
    this.playerLight = undefined;
    for (const p of this.portalHalos) p.img.destroy();
    this.portalHalos = [];
    this.layer?.destroy();
    this.layer = undefined;
    this.tilemap?.destroy();
    this.tilemap = undefined;
    this.dynamicRects = [];
  }

  private rebuildDynamicRects(): void {
    this.dynamicRects.length = 0;
    for (const n of this.npcs) this.dynamicRects.push(n.rect);
    for (const c of this.chests) if (!c.opened) this.dynamicRects.push(c.rect);
    for (const r of this.resources) if (r.rect) this.dynamicRects.push(r.rect);
  }

  /* --------------------------------------------------------------- lighting */
  private addHalo(x: number, y: number, color: number, radius: number, alpha: number, flicker: boolean, player: boolean, always: boolean, existing?: Phaser.GameObjects.Image): void {
    let img = existing;
    if (!img) {
      img = this.scene.add.image(x, y, 'fx-light_radial').setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.LIGHTS);
      img.setTint(color).setScale((radius * 2) / 256).setAlpha(alpha);
    }
    this.lights.push({ img, baseAlpha: alpha, radius, flicker, phase: Math.random() * 10, player, always });
  }

  updateLighting(look: TimeLook, now: number): void {
    this.lastLook = look;
    this.darkness.setFillStyle(look.ambientColor, 1);
    for (const l of this.lights) {
      if (l.player && this.player.dead) {
        l.img.setVisible(false);
        continue;
      }
      let alpha = l.baseAlpha * (l.always ? 1 : Math.min(1, look.darkness * 1.06 + (this.def?.environment === 'cavern' ? 0.08 : 0)));
      if (alpha < 0.015) {
        l.img.setVisible(false);
        continue;
      }
      let scale = (l.radius * 2) / 256;
      if (l.flicker) {
        const f = 0.88 + 0.09 * Math.sin(now * 0.011 + l.phase) + 0.04 * Math.sin(now * 0.029 + l.phase * 2.3);
        alpha *= f;
        scale *= 0.97 + 0.05 * f;
      }
      l.img.setVisible(true).setAlpha(Math.min(1, alpha)).setScale(scale);
    }
    if (this.playerLight) {
      // Visibility and alpha are handled by the light loop above; only position follows the knight.
      this.playerLight.setPosition(Math.round(this.player.x), Math.round(this.player.y - 16));
    }
  }

  /* ---------------------------------------------------------------- weather */
  private makeEmitter(texture: string, config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig): Phaser.GameObjects.Particles.ParticleEmitter {
    const emitter = this.scene.add.particles(0, 0, texture, config);
    emitter.setDepth(DEPTH.WEATHER);
    emitter.startFollow(this.player.sprite);
    this.weatherEmitters.push(emitter);
    return emitter;
  }

  private setupWeather(): void {
    for (const e of this.weatherEmitters) e.destroy();
    this.weatherEmitters = [];
    this.fireflies = null;
    const p = PARTICLE_SCALE[this.quality];
    const env = this.def.environment;

    if (env === 'meadow') {
      // drifting pollen by day
      this.makeEmitter('fx-particle', {
        lifespan: 5200,
        frequency: Math.max(70, 260 / p),
        quantity: 1,
        speedX: { min: -12, max: 12 },
        speedY: { min: -10, max: 4 },
        scale: { start: 0.58, end: 0.25 },
        alpha: { start: 0.5, end: 0 },
        tint: [0xfff2c0, 0xffe6a0, 0xd8f5b0],
        blendMode: Phaser.BlendModes.ADD,
        emitZone: new Phaser.GameObjects.Particles.Zones.RandomZone(new Phaser.Geom.Rectangle(-340, -200, 680, 400) as unknown as Phaser.Types.GameObjects.Particles.RandomZoneSource),
      });
      // fireflies only at night and never on LOW
      if (this.quality !== 'LOW') {
        this.fireflies = this.makeEmitter('fx-firefly', {
          lifespan: 4200,
          frequency: Math.max(140, 420 / p),
          quantity: 1,
          speedX: { min: -16, max: 16 },
          speedY: { min: -10, max: 6 },
          scale: { start: 1.2, end: 0.7 },
          alpha: { start: 0.9, end: 0 },
          tint: [0xffef8a, 0xc8ff9a],
          blendMode: Phaser.BlendModes.ADD,
          emitZone: new Phaser.GameObjects.Particles.Zones.RandomZone(new Phaser.Geom.Rectangle(-320, -180, 640, 360) as unknown as Phaser.Types.GameObjects.Particles.RandomZoneSource),
        });
        this.fireflies.stop();
      }
    } else if (env === 'forest') {
      // light rain
      this.makeEmitter('fx-rain', {
        lifespan: 1500,
        frequency: Math.max(35, 55 / p),
        quantity: 1,
        speedX: { min: -80, max: -45 },
        speedY: { min: 300, max: 380 },
        scale: 1,
        alpha: { start: 0.55, end: 0.15 },
        tint: [0xa9cce8, 0xc4e0f4],
        emitZone: new Phaser.GameObjects.Particles.Zones.RandomZone(new Phaser.Geom.Rectangle(-380, -240, 780, 130) as unknown as Phaser.Types.GameObjects.Particles.RandomZoneSource),
      });
      // drifting leaves
      if (this.quality !== 'LOW') {
        this.makeEmitter('fx-leaves', {
          lifespan: 5200,
          frequency: Math.max(160, 520 / p),
          quantity: 1,
          frame: [0, 1],
          speedX: { min: -28, max: 28 },
          speedY: { min: 18, max: 42 },
          rotate: { min: 0, max: 360 },
          scale: { start: 0.95, end: 0.7 },
          alpha: { start: 0.9, end: 0.45 },
          emitZone: new Phaser.GameObjects.Particles.Zones.RandomZone(new Phaser.Geom.Rectangle(-350, -200, 700, 380) as unknown as Phaser.Types.GameObjects.Particles.RandomZoneSource),
        });
      }
    } else {
      // cave dust motes
      this.makeEmitter('fx-particle', {
        lifespan: 5200,
        frequency: Math.max(80, 200 / p),
        quantity: 1,
        speedX: { min: -8, max: 8 },
        speedY: { min: -6, max: 4 },
        scale: { start: 0.55, end: 0.3 },
        alpha: { start: 0.4, end: 0 },
        tint: [0x8fd4ff, 0xc0b0ff, 0x9ff2e0],
        blendMode: Phaser.BlendModes.ADD,
        emitZone: new Phaser.GameObjects.Particles.Zones.RandomZone(new Phaser.Geom.Rectangle(-320, -180, 640, 360) as unknown as Phaser.Types.GameObjects.Particles.RandomZoneSource),
      });
      if (this.quality !== 'LOW') {
        this.makeEmitter('fx-firefly', {
          lifespan: 3000,
          frequency: Math.max(200, 520 / p),
          quantity: 1,
          speedX: { min: -10, max: 10 },
          speedY: { min: -10, max: 6 },
          scale: { start: 1.1, end: 0.5 },
          alpha: { start: 0.8, end: 0 },
          tint: [0x9fe8ff, 0xd0b8ff],
          blendMode: Phaser.BlendModes.ADD,
          emitZone: new Phaser.GameObjects.Particles.Zones.RandomZone(new Phaser.Geom.Rectangle(-300, -170, 600, 340) as unknown as Phaser.Types.GameObjects.Particles.RandomZoneSource),
        });
      }
    }
  }

  /* ------------------------------------------------------------------ grass */
  private setupGrass(): void {
    const count = GRASS_COUNT[this.quality];
    if (count <= 0 || this.def.environment === 'cavern') return;
    const allowed = this.def.environment === 'meadow' ? GRASSY_TILES : FOREST_TILES;
    const rng = this.sprng(this.def.seed + 777);
    let placed = 0;
    let attempts = 0;
    while (placed < count && attempts < count * 14) {
      attempts++;
      const tx = Math.floor(rng() * this.def.width);
      const ty = Math.floor(rng() * this.def.height);
      const tile = this.built.tiles[ty][tx];
      if (!allowed.has(tile)) continue;
      // no grass on top of solid props or near paths where it would look out of place
      const x = tx * TILE_SIZE + 6 + Math.floor(rng() * 36);
      const y = ty * TILE_SIZE + 44;
      if (this.built.staticRects.some((r) => x > r.x - 4 && x < r.x + r.w + 4 && y > r.y && y < r.y + r.h + 10)) continue;
      const spr = this.scene.add.image(x, y, 'fx-grass_tuft', placed % 2);
      spr.setOrigin(0.5, 1).setDepth(DEPTH.GROUND_DECOR);
      if (rng() < 0.5) spr.setFlipX(true);
      this.grassSprites.push(spr);
      this.scene.tweens.add({
        targets: spr,
        angle: { from: -3.5, to: 3.5 },
        duration: 900 + rng() * 700,
        delay: rng() * 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      placed++;
    }
  }

  private sprng(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  applyQuality(quality: Quality): void {
    if (quality === this.quality) return;
    this.quality = quality;
    if (this.def) {
      this.setupWeather();
      for (const img of this.grassSprites) {
        this.scene.tweens.killTweensOf(img);
        img.destroy();
      }
      this.grassSprites = [];
      this.setupGrass();
    }
  }

  /* ----------------------------------------------------------------- update */
  update(now: number, deltaMs: number, player: PlayerSystem, input: InputSystem, active: boolean, look: TimeLook): void {
    const dt = Math.min(deltaMs, 50) / 1000;
    this.updateLighting(look, now);

    // water tiles ripple through three frames
    this.waterTimer += dt;
    if (this.waterTimer >= 0.32 && this.layer) {
      this.waterTimer -= 0.32;
      this.waterPhase = (this.waterPhase + 1) % 3;
      for (const w of this.waterTiles) {
        this.layer.putTileAt(WATER_TILES[(w.base + this.waterPhase) % 3], w.x, w.y);
      }
    }

    // portal glow pulse
    for (const p of this.portalHalos) {
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.004 + p.phase);
      p.img.setAlpha(0.24 + pulse * 0.18);
      p.img.setScale(1.1 + pulse * 0.2);
    }

    // fireflies appear after dusk
    if (this.fireflies) {
      const should = look.darkness > 0.34;
      if (should !== this.fireflyShouldEmit) {
        this.fireflyShouldEmit = should;
        if (should) this.fireflies.start();
        else this.fireflies.stop();
      }
    }

    if (!active) {
      this.emitPrompt(null);
      return;
    }

    // Landmark discovery (checked a few times per second).
    if (now >= this.landmarkCheckAt) {
      this.landmarkCheckAt = now + 320;
      for (const lm of this.def.landmarks) {
        if (this.world.world.discoveredLandmarks.includes(lm.id)) continue;
        const dx = player.x - lm.x * TILE_SIZE;
        const dy = player.y - lm.y * TILE_SIZE;
        if (dx * dx + dy * dy <= lm.radius * TILE_SIZE * lm.radius * TILE_SIZE) {
          if (this.world.discoverLandmark(lm.id)) {
            bus.emit('ui:toast', { text: `Discovered: ${lm.name}`, tone: 'info' });
            this.fx.spawnRing(player.x, player.y - 14, 0xffe6a8, 0.8, 500);
          }
        }
      }
    }

    // Refresh the nearest interactable every ~90ms and on the first frame.
    if (now >= this.promptCheckAt) {
      this.promptCheckAt = now + 90;
      this.scanInteractables(player);
    }

    if (input.wasPressed('interact') && now >= this.interactCooldownUntil) {
      if (this.currentNpc) {
        this.interactCooldownUntil = now + 250;
        const npc = this.currentNpc.def;
        this.emitPrompt(null);
        bus.emit('ui:npc', { id: npc.id, name: npc.name, title: npc.title, service: npc.service, lines: npc.lines });
        return;
      }
      if (this.currentChest) {
        this.interactCooldownUntil = now + 250;
        this.openChest(this.currentChest);
        return;
      }
      if (this.currentResource) {
        this.interactCooldownUntil = now + 250;
        this.gatherResource(this.currentResource);
        return;
      }
    }

    // Portals trigger when the knight steps into the glowing gate area.
    if (now >= this.portalCooldownUntil) {
      for (const portal of this.def.portals) {
        const dx = player.x - portal.x * TILE_SIZE;
        const dy = player.y - portal.y * TILE_SIZE;
        const r = portal.radius * TILE_SIZE;
        if (dx * dx + dy * dy <= r * r) {
          this.portalCooldownUntil = now + 900;
          this.emitPrompt(null);
          this.callbacks.onPortal(portal);
          break;
        }
      }
    }
  }

  private scanInteractables(player: PlayerSystem): void {
    const px = player.x;
    const py = player.y;
    let bestDist = Infinity;
    let npc: NpcRuntime | null = null;
    let chest: ChestRuntime | null = null;
    let resource: ResourceRuntime | null = null;
    let label: string | null = null;

    for (const n of this.npcs) {
      const d = Math.hypot(px - n.x, py - n.y);
      if (d <= 54 && d < bestDist) {
        bestDist = d;
        npc = n; chest = null; resource = null;
        label = `Talk to ${n.def.name}`;
      }
    }
    for (const c of this.chests) {
      if (c.opened) continue;
      const d = Math.hypot(px - c.x, py - (c.y - 8));
      if (d <= 52 && d < bestDist) {
        bestDist = d;
        chest = c; npc = null; resource = null;
        label = `Open ${c.def.label}`;
      }
    }
    for (const r of this.resources) {
      const d = Math.hypot(px - r.x, py - (r.y - 6));
      if (d <= 50 && d < bestDist) {
        bestDist = d;
        resource = r; npc = null; chest = null;
        label = `Gather ${r.def.label}`;
      }
    }
    this.currentNpc = npc;
    this.currentChest = chest;
    this.currentResource = resource;
    this.emitPrompt(label);
  }

  private emitPrompt(label: string | null): void {
    if (label === this.promptLabel) return;
    this.promptLabel = label;
    bus.emit('ui:prompt', { label });
  }

  private openChest(chest: ChestRuntime): void {
    if (chest.opened) return;
    chest.opened = true;
    this.world.markChestOpened(this.zoneId, chest.def.id);
    chest.sprite.setTexture('prop-chest_open');
    this.rebuildDynamicRects();

    const def = chest.def;
    this.world.addGold(def.gold);
    const parts: string[] = [`${def.gold} gold`];
    this.fx.spawnText(chest.x, chest.y - 44, `+${def.gold} gold`, '#ffe08a', 12, 26, 900);
    this.fx.spawnFlash(chest.x, chest.y - 18, 0xffe2a0, 0.9, 260);
    this.fx.spawnRing(chest.x, chest.y - 14, 0xffe2a0, 0.8, 420);
    let line = 0;
    for (const [itemId, qty] of Object.entries(def.items)) {
      if (!qty) continue;
      const id = itemId as ItemId;
      this.world.addItem(id, qty);
      parts.push(`${qty} ${ITEMS[id].name}`);
      if (line === 0) this.fx.spawnText(chest.x, chest.y - 62, `+${qty} ${ITEMS[id].name}`, '#c9f3ff', 10, 24, 1000);
      line++;
    }
    bus.emit('ui:toast', { text: `${def.label}: ${parts.join(', ')}`, tone: 'gold' });
    this.currentChest = null;
    this.emitPrompt(null);
    this.scanInteractables(this.player);
  }

  private gatherResource(resource: ResourceRuntime): void {
    const def = resource.def;
    const item: ItemId = def.kind === 'herb' ? 'herb' : def.kind === 'iron_node' ? 'iron_ore' : 'crystal_shard';
    this.world.addItem(item, 1);
    this.world.markGathered(this.zoneId, def.id);
    this.fx.spawnText(resource.x, resource.y - 34, `+1 ${ITEMS[item].name}`, '#bff0a8', 11, 24, 800);
    this.fx.spawnFlash(resource.x, resource.y - 16, 0xd8f5c0, 0.55, 200);
    resource.sprite.destroy();
    resource.halo?.destroy();
    const idx = this.resources.indexOf(resource);
    if (idx >= 0) this.resources.splice(idx, 1);
    this.rebuildDynamicRects();
    this.callbacks.onResourceGathered(item);
    this.currentResource = null;
    this.emitPrompt(null);
    this.scanInteractables(this.player);
  }

  /* -------------------------------------------------------------- utilities */
  /** Screen-space minimap base for the HUD; rebuilt when the zone changes. */
  getMinimapCacheKey(): string {
    return `minimap-${this.zoneId}-${this.def.width}x${this.def.height}`;
  }

  /** Checks whether a spawn point is free; used when a loaded save has bad coordinates. */
  isSpawnBlocked(x: number, y: number): boolean {
    return this.isBlockedStatic(x, y, PLAYER_RADIUS + 1);
  }

  /** Rebuilds the zone at the start of a new day (respawns resources and enemies). */
  refreshForNewDay(): void {
    this.loadZone(this.zoneId);
  }

  destroy(): void {
    this.cleanupZone();
    this.darkness.destroy();
  }
}
