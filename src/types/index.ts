export type Direction = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Quality = 'LOW' | 'MEDIUM' | 'HIGH';
export type TouchMode = 'AUTO' | 'ON' | 'OFF';
export type ZoneId = string;
export type Environment = 'meadow' | 'forest' | 'cavern';

export interface Vec2 {
  x: number;
  y: number;
}

export type ItemId =
  | 'potion_health'
  | 'potion_stamina'
  | 'herb'
  | 'iron_ore'
  | 'slime_gel'
  | 'wolf_pelt'
  | 'bat_wing'
  | 'crystal_shard'
  | 'ancient_relic';

export interface ItemDef {
  id: ItemId;
  name: string;
  description: string;
  sellPrice: number;
  buyPrice?: number;
}

/* ------------------------------------------------------------------ enemies */
export type EnemyKind = 'slime' | 'wolf' | 'bat';
export type EnemyAIState = 'IDLE' | 'PATROL' | 'DETECT' | 'CHASE' | 'ATTACK' | 'HURT' | 'RETURN' | 'DEAD';

export interface LootEntry {
  item: ItemId | 'gold';
  min: number;
  max: number;
  chance: number;
}

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  sheet: string;
  hp: number;
  damage: number;
  speed: number;
  chaseSpeed: number;
  xp: number;
  goldMin: number;
  goldMax: number;
  detectRange: number;
  loseRange: number;
  attackRange: number;
  attackCooldown: number;
  attackWindup: number;
  attackRadius: number;
  attackKnockback: number;
  patrolRadius: number;
  idleTime: number;
  bodyRadius: number;
  hurtRadius: number;
  scale: number;
  shadowWidth: number;
  depthOffset: number;
  canFly: boolean;
  loot: LootEntry[];
}

export interface EnemySpawn {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
}

/* -------------------------------------------------------------------- zones */
export interface PortalDef {
  id: string;
  to: ZoneId;
  toPortal: string;
  x: number;
  y: number;
  radius: number;
  label: string;
  propKind?: string;
}

export interface BuildingDef {
  id: string;
  kind: 'inn' | 'forge' | 'house';
  x: number;
  y: number;
}

export type NpcService = 'inn' | 'forge' | 'shop' | 'quests' | 'talk';

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  service: NpcService;
  sprite: string;
  x: number;
  y: number;
  lines: string[];
}

export interface ChestDef {
  id: string;
  x: number;
  y: number;
  gold: number;
  items: Partial<Record<ItemId, number>>;
  label: string;
}

export interface ResourceDef {
  id: string;
  kind: 'herb' | 'iron_node' | 'crystal';
  x: number;
  y: number;
  label: string;
}

export interface LandmarkDef {
  id: string;
  name: string;
  x: number;
  y: number;
  radius: number;
  hidden?: boolean;
}

export interface PropDef {
  kind: string;
  x: number;
  y: number;
  flip?: boolean;
  solid?: boolean;
  light?: { color: number; radius: number; alpha: number; flicker?: boolean };
  sway?: boolean;
}

export interface ZoneDef {
  id: ZoneId;
  name: string;
  subtitle: string;
  environment: Environment;
  width: number;
  height: number;
  seed: number;
  mapX: number;
  mapY: number;
  mapW: number;
  mapH: number;
  spawn: Vec2;
  spawnByPortal?: Record<string, Vec2>;
  portals: PortalDef[];
  buildings: BuildingDef[];
  npcs: NpcDef[];
  props: PropDef[];
  chests: ChestDef[];
  resources: ResourceDef[];
  enemies: EnemySpawn[];
  landmarks: LandmarkDef[];
  ambient: { fogColor: number; fogAlpha: number };
  weather: 'pollen' | 'rain' | 'dungeon';
  treeCount: number;
  bushCount: number;
  rockCount: number;
  ruins?: { x: number; y: number; w: number; h: number }[];
  secretGlade?: { x: number; y: number; w: number; h: number };
  /** Inclusive tile rectangles carved out of the rock in cavern zones. */
  caveRooms?: { x0: number; y0: number; x1: number; y1: number }[];
  caveCorridors?: { x0: number; y0: number; x1: number; y1: number }[];
}

/* --------------------------------------------------------------------- save */
export interface PlayerSave {
  zoneId: ZoneId;
  x: number;
  y: number;
  facing: Direction;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  level: number;
  xp: number;
  gold: number;
  weaponTier: number;
  armorTier: number;
  kills: number;
}

export interface ZoneStateSave {
  chests: string[];
  gathered: Record<string, number>;
  defeated: Record<string, number>;
  discovered: boolean;
}

export interface QuestState {
  status: 'available' | 'active' | 'completed' | 'claimed';
}

export interface WorldSave {
  currentZone: ZoneId;
  day: number;
  minutes: number;
  inventory: Partial<Record<ItemId, number>>;
  zones: Record<string, ZoneStateSave>;
  visitedZones: ZoneId[];
  discoveredLandmarks: string[];
  quests: Record<string, QuestState>;
  questProgress: Record<string, number>;
  playSeconds: number;
}

export interface SaveData {
  version: number;
  slot: number;
  createdAt: number;
  updatedAt: number;
  player: PlayerSave;
  world: WorldSave;
}

export interface SlotSummary {
  slot: number;
  empty: boolean;
  corrupted?: boolean;
  level: number;
  zoneName: string;
  day: number;
  gold: number;
  playSeconds: number;
  updatedAt: number;
}

export interface SettingsData {
  quality: Quality;
  touchControls: TouchMode;
  showFps: boolean;
  language?: 'vi' | 'en';
  screenShake?: boolean;
  ambientEffects?: boolean;
  lighting?: boolean;
  particles?: boolean;
  weatherEffects?: boolean;
  touchOpacity?: number;
}

/* ----------------------------------------------------------------------- UI */
export interface HudSnapshot {
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  level: number;
  xp: number;
  xpNext: number;
  gold: number;
  day: number;
  minutes: number;
  phase: string;
  zoneId: ZoneId;
  zoneName: string;
  canInteract: boolean;
  interactLabel: string;
  skillCooldown: number;
  skillCooldownMax: number;
  potions: { health: number; stamina: number };
}

export interface InteractTarget {
  kind: 'npc' | 'chest' | 'resource';
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface NpcInfo {
  id: string;
  name: string;
  title: string;
  service: NpcService;
  lines: string[];
}

export interface QuestDef {
  id: string;
  title: string;
  description: string;
  type: 'kill' | 'gather' | 'explore';
  target: string;
  count: number;
  rewardGold: number;
  rewardXp: number;
  rewardItems?: Partial<Record<ItemId, number>>;
}
