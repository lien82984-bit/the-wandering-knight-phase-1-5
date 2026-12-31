import type { Vec2 } from '../types';

export const GAME_TITLE = 'THE WANDERING KNIGHT';
export const GAME_VERSION = '0.1.0';
export const SAVE_VERSION = 2;

/** Logical render resolution. The canvas is scaled with FIT and crisp pixels. */
export const VIEW_WIDTH = 640;
export const VIEW_HEIGHT = 360;

export const TILE_SIZE = 48;

/** Player stat curve. */
export const BASE_HP = 100;
export const BASE_STAMINA = 100;
export const HP_PER_LEVEL = 14;
export const STAMINA_PER_LEVEL = 6;
export const XP_BASE = 70;
export const XP_GROWTH = 1.35;

/** Weapon and armour tiers. Tier 0 is the starting gear. */
export const WEAPON_TIERS = [
  { name: 'Worn Shortsword', damage: 12, price: 0, iron: 0, crystal: 0 },
  { name: 'Tempered Blade', damage: 17, price: 80, iron: 2, crystal: 0 },
  { name: 'Knightsteel Sword', damage: 24, price: 190, iron: 4, crystal: 1 },
  { name: 'Dawnbreaker', damage: 33, price: 380, iron: 6, crystal: 3 },
];

export const ARMOR_TIERS = [
  { name: 'Worn Plate', reduction: 0, price: 0, pelt: 0, iron: 0 },
  { name: 'Reinforced Plate', reduction: 3, price: 70, pelt: 1, iron: 1 },
  { name: 'Knightsteel Plate', reduction: 6, price: 170, pelt: 2, iron: 3 },
  { name: 'Guardian Plate', reduction: 10, price: 340, pelt: 4, iron: 5 },
];

/** Combat tuning. */
export const COMBAT = {
  attackCooldownMs: 420,
  attackStamina: 10,
  attackWindupMs: 80,
  attackActiveMs: 110,
  attackRadius: 44,
  attackMinDot: 0.12,
  attackKnockback: 150,
  skillCooldownMs: 6000,
  skillStamina: 35,
  skillRadius: 78,
  skillMultiplier: 1.7,
  dodgeCooldownMs: 700,
  dodgeStamina: 22,
  dodgeSpeed: 310,
  dodgeDurationMs: 230,
  dodgeIFramesMs: 330,
  blockReduction: 0.72,
  blockStaminaCost: 18,
  hitIFramesMs: 650,
  playerKnockbackResistMs: 120,
  critChance: 0.1,
  critMultiplier: 1.6,
};

export const PLAYER_SPEED = 116;
export const PLAYER_BLOCK_SPEED_FACTOR = 0.45;
export const PLAYER_RADIUS = 10;
export const PLAYER_ORIGIN_Y = 0.875;

/** Time: one in-game day lasts this many real seconds. */
export const DAY_LENGTH_SECONDS = 600;
export const MINUTES_PER_DAY = 1440;
export const GAME_MINUTES_PER_SECOND = MINUTES_PER_DAY / DAY_LENGTH_SECONDS;
export const AUTOSAVE_INTERVAL_MS = 25000;

export const ZONE_BANNER_MS = 3200;

/** Time phases and their ambient multiply colours. */
export interface TimePhase {
  id: 'morning' | 'noon' | 'evening' | 'night';
  label: string;
  /** Start minute, inclusive. */
  from: number;
}

export const TIME_PHASES: TimePhase[] = [
  { id: 'morning', label: 'Morning', from: 6 * 60 },
  { id: 'noon', label: 'Noon', from: 11 * 60 + 30 },
  { id: 'evening', label: 'Evening', from: 17 * 60 },
  { id: 'night', label: 'Night', from: 20 * 60 },
];

/** Facing rows on the knight sheet: S, SW, W, NW, N, NE, E, SE. */
export const DIR_VECTORS: Vec2[] = [
  { x: 0, y: 1 },
  { x: -0.7071, y: 0.7071 },
  { x: -1, y: 0 },
  { x: -0.7071, y: -0.7071 },
  { x: 0, y: -1 },
  { x: 0.7071, y: -0.7071 },
  { x: 1, y: 0 },
  { x: 0.7071, y: 0.7071 },
];

export const DIR_ANGLES: number[] = [
  Math.PI / 2, (3 * Math.PI) / 4, Math.PI, (-3 * Math.PI) / 4, -Math.PI / 2, -Math.PI / 4, 0, Math.PI / 4,
];

export const QUALITY_ORDER: Array<'LOW' | 'MEDIUM' | 'HIGH'> = ['LOW', 'MEDIUM', 'HIGH'];

export const PARTICLE_SCALE = { LOW: 0.25, MEDIUM: 0.6, HIGH: 1 } as const;
export const MAX_ACTIVE_AI = { LOW: 6, MEDIUM: 10, HIGH: 18 } as const;
export const GRASS_COUNT = { LOW: 0, MEDIUM: 26, HIGH: 64 } as const;
