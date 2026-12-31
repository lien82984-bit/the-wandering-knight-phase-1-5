/** Tile ids in the terrain tileset (8 columns, 48x48 pixels per tile). */
export const TILE = {
  GRASS: 0,
  GRASS_FLOWER: 1,
  GRASS_LUSH: 2,
  GRASS_DRY: 3,
  DIRT: 4,
  DIRT_PEBBLE: 5,
  COBBLE: 6,
  COBBLE_ALT: 7,
  SAND: 8,
  WATER_A: 9,
  WATER_B: 10,
  WATER_C: 11,
  FOREST: 12,
  FOREST_LEAF: 13,
  FOREST_DARK: 14,
  FOREST_PATH: 15,
  CAVE: 16,
  CAVE_PEBBLE: 17,
  CAVE_CRYSTAL: 18,
  CAVE_WALL: 19,
  CAVE_WALL_DARK: 20,
  BRIDGE: 21,
  RUIN_FLOOR: 22,
  DIRT_DARK: 23,
  GRASS_TALL: 24,
  MOSS_STONE: 25,
  CAVE_MOSS: 26,
  WOOD_FLOOR: 27,
} as const;

export const TILESET_COLUMNS = 8;
export const WATER_TILES: number[] = [TILE.WATER_A, TILE.WATER_B, TILE.WATER_C];

export function isWaterTile(tile: number): boolean {
  return tile === TILE.WATER_A || tile === TILE.WATER_B || tile === TILE.WATER_C;
}

/** Tiles where grass tufts, flowers or scattered trees may be placed. */
export const GRASSY_TILES = new Set<number>([
  TILE.GRASS,
  TILE.GRASS_FLOWER,
  TILE.GRASS_LUSH,
  TILE.GRASS_DRY,
  TILE.GRASS_TALL,
]);

export const FOREST_TILES = new Set<number>([
  TILE.FOREST,
  TILE.FOREST_LEAF,
  TILE.FOREST_DARK,
]);
