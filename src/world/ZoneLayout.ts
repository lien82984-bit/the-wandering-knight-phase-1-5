import { TILE_SIZE } from '../config/constants';
import { ZONES } from '../data/zones';
import type { PropDef, ZoneDef } from '../types';
import { hash2, seededRandom } from '../utils/math';
import { FOREST_TILES, GRASSY_TILES, isWaterTile, TILE } from './Tiles';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlacedProp extends PropDef {
  px: number;
  py: number;
  rect?: Rect;
}

export interface BuildingPlacement {
  id: string;
  kind: 'inn' | 'forge' | 'house';
  px: number;
  py: number;
  rect: Rect;
}

export interface BuiltZone {
  def: ZoneDef;
  tiles: number[][];
  collision: boolean[][];
  props: PlacedProp[];
  buildings: BuildingPlacement[];
  staticRects: Rect[];
  waterTiles: Array<{ x: number; y: number }>;
}

interface Footprint {
  w: number;
  h: number;
  off: number;
  solid: boolean;
}

/**
 * Footprints are measured in tiles. The sprite anchor (x, y) is the bottom
 * centre, `off` leaves a small gap to the feet of the object, and w/h is the
 * blocking rectangle centred on x.
 */
export const PROP_SPECS: Record<string, Footprint> = {
  tree_oak: { w: 0.58, h: 0.46, off: 0.04, solid: true },
  tree_oak_2: { w: 0.58, h: 0.46, off: 0.04, solid: true },
  tree_pine: { w: 0.5, h: 0.44, off: 0.04, solid: true },
  tree_pine_2: { w: 0.5, h: 0.44, off: 0.04, solid: true },
  tree_ancient: { w: 1.2, h: 0.7, off: 0.06, solid: true },
  bush: { w: 0.8, h: 0.5, off: 0.06, solid: true },
  rock: { w: 0.8, h: 0.5, off: 0.06, solid: true },
  rock_2: { w: 0.8, h: 0.5, off: 0.06, solid: true },
  iron_node: { w: 0.75, h: 0.5, off: 0.05, solid: true },
  pillar: { w: 0.62, h: 0.5, off: 0.05, solid: true },
  ruin_wall: { w: 2.0, h: 0.55, off: 0.05, solid: true },
  stall: { w: 2.05, h: 0.8, off: 0.12, solid: true },
  well: { w: 1.05, h: 0.62, off: 0.12, solid: true },
  tent: { w: 2.0, h: 0.85, off: 0.08, solid: true },
  campfire: { w: 0.7, h: 0.45, off: 0.05, solid: true },
  crystal: { w: 0.6, h: 0.42, off: 0.05, solid: true },
  crystal_small: { w: 0.3, h: 0.25, off: 0.05, solid: false },
  torch: { w: 0, h: 0, off: 0, solid: false },
  sign_blackwood: { w: 0.42, h: 0.3, off: 0.04, solid: true },
  sign_cavern: { w: 0.42, h: 0.3, off: 0.04, solid: true },
  sign_village: { w: 0.42, h: 0.3, off: 0.04, solid: true },
  village_gate: { w: 0, h: 0, off: 0, solid: false },
  cave_gate: { w: 0, h: 0, off: 0, solid: false },
  fence_h: { w: 1.0, h: 0.28, off: 0.02, solid: true },
  fence_v: { w: 0.3, h: 0.9, off: 0.0, solid: true },
};

export const BUILDING_FOOTPRINTS: Record<string, Footprint> = {
  inn: { w: 4.25, h: 2.0, off: 0.05, solid: true },
  forge: { w: 3.45, h: 2.0, off: 0.05, solid: true },
  house: { w: 2.55, h: 1.75, off: 0.05, solid: true },
};

export function propRect(prop: PropDef): Rect | undefined {
  const spec = PROP_SPECS[prop.kind];
  if (!spec) return undefined;
  const solid = prop.solid ?? spec.solid;
  if (!solid || spec.w <= 0) return undefined;
  const cx = prop.x * TILE_SIZE;
  const by = prop.y * TILE_SIZE;
  return {
    x: cx - (spec.w * TILE_SIZE) / 2,
    y: by - spec.off * TILE_SIZE - spec.h * TILE_SIZE,
    w: spec.w * TILE_SIZE,
    h: spec.h * TILE_SIZE,
  };
}

export function buildingRect(kind: string, x: number, y: number): Rect {
  const spec = BUILDING_FOOTPRINTS[kind];
  const cx = x * TILE_SIZE;
  const by = y * TILE_SIZE;
  return {
    x: cx - (spec.w * TILE_SIZE) / 2,
    y: by - spec.off * TILE_SIZE - spec.h * TILE_SIZE,
    w: spec.w * TILE_SIZE,
    h: spec.h * TILE_SIZE,
  };
}

function fillTiles(w: number, h: number, value: number): number[][] {
  return Array.from({ length: h }, () => Array<number>(w).fill(value));
}

function fillBools(w: number, h: number, value: boolean): boolean[][] {
  return Array.from({ length: h }, () => Array<boolean>(w).fill(value));
}

function inBounds(x: number, y: number, w: number, h: number): boolean {
  return x >= 0 && y >= 0 && x < w && y < h;
}

/** Brushes a walkable tile ribbon along a polyline measured in tile coordinates. */
function brushPath(
  tiles: number[][],
  reserved: boolean[][],
  points: Array<[number, number]>,
  width: number,
  tile: number,
  altTile: number,
  seed: number,
  onlyOver?: Set<number>,
): void {
  const h = tiles.length;
  const w = tiles[0].length;
  const radius = width / 2;
  const r = Math.round(radius);
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const len = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(len / 0.3));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      const minX = Math.floor(cx - radius);
      const maxX = Math.floor(cx + radius);
      const minY = Math.floor(cy - radius);
      const maxY = Math.floor(cy + radius);
      for (let ty = minY; ty <= maxY; ty++) {
        for (let tx = minX; tx <= maxX; tx++) {
          if (!inBounds(tx, ty, w, h)) continue;
          // round the path corners slightly
          const dx = Math.max(minX + r - tx, 0, tx - (maxX - r));
          const dy = Math.max(minY + r - ty, 0, ty - (maxY - r));
          if (dx * dx + dy * dy > (r + 0.45) * (r + 0.45)) continue;
          if (onlyOver && !onlyOver.has(tiles[ty][tx])) continue;
          const hsh = hash2(tx, ty, seed);
          tiles[ty][tx] = hsh > 0.84 ? altTile : tile;
          reserved[ty][tx] = true;
        }
      }
    }
  }
}

function reserveRect(reserved: boolean[][], x: number, y: number, w: number, h: number): void {
  const H = reserved.length;
  const W = reserved[0].length;
  for (let ty = Math.floor(y); ty < Math.ceil(y + h); ty++) {
    for (let tx = Math.floor(x); tx < Math.ceil(x + w); tx++) {
      if (inBounds(tx, ty, W, H)) reserved[ty][tx] = true;
    }
  }
}

function reserveCircle(reserved: boolean[][], cx: number, cy: number, r: number): void {
  const H = reserved.length;
  const W = reserved[0].length;
  for (let ty = Math.floor(cy - r); ty <= Math.ceil(cy + r); ty++) {
    for (let tx = Math.floor(cx - r); tx <= Math.ceil(cx + r); tx++) {
      if (!inBounds(tx, ty, W, H)) continue;
      if ((tx + 0.5 - cx) ** 2 + (ty + 0.5 - cy) ** 2 <= r * r) reserved[ty][tx] = true;
    }
  }
}

function buildMeadow(def: ZoneDef, tiles: number[][], collision: boolean[][], reserved: boolean[][]): void {
  const W = def.width;
  const H = def.height;
  // meadow grass with soft noise-based patches
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const n = hash2(tx >> 1, ty >> 1, def.seed);
      const m = hash2(tx, ty, def.seed + 5);
      let t: number = TILE.GRASS;
      if (n > 0.7) t = TILE.GRASS_LUSH;
      if (m > 0.92) t = TILE.GRASS_FLOWER;
      else if (n < 0.16) t = TILE.GRASS_DRY;
      if (ty >= 22 && n > 0.32 && n < 0.52) t = TILE.GRASS_TALL;
      tiles[ty][tx] = t;
    }
  }

  // dirt paths (reserved so trees and buildings never block them)
  brushPath(tiles, reserved, [[2.2, 16.0], [16.2, 16.0]], 1.25, TILE.DIRT, TILE.DIRT_PEBBLE, def.seed + 11);
  brushPath(tiles, reserved, [[27.8, 16.0], [41.8, 16.0]], 1.25, TILE.DIRT, TILE.DIRT_PEBBLE, def.seed + 12);
  brushPath(tiles, reserved, [[17.0, 15.4], [14.4, 15.0], [12.9, 14.9]], 1.3, TILE.DIRT, TILE.DIRT_PEBBLE, def.seed + 13);
  brushPath(tiles, reserved, [[27.0, 14.2], [30.0, 14.0], [31.5, 13.8]], 1.2, TILE.DIRT, TILE.DIRT_PEBBLE, def.seed + 14);
  brushPath(tiles, reserved, [[8.6, 16.6], [8.6, 21.6]], 1.2, TILE.DIRT, TILE.DIRT_PEBBLE, def.seed + 15);
  brushPath(tiles, reserved, [[11.0, 23.2], [15.0, 23.6], [17.0, 23.0]], 1.1, TILE.DIRT, TILE.DIRT_PEBBLE, def.seed + 16);
  // path from plaza to the pond shore
  brushPath(tiles, reserved, [[27.2, 15.8], [29.0, 13.0], [30.6, 10.6]], 1.1, TILE.DIRT, TILE.DIRT_PEBBLE, def.seed + 17);

  // village square (cobblestone) and door aprons
  for (let ty = 13; ty <= 19; ty++) {
    for (let tx = 17; tx <= 27; tx++) {
      tiles[ty][tx] = hash2(tx, ty, def.seed + 21) > 0.5 ? TILE.COBBLE : TILE.COBBLE_ALT;
      reserved[ty][tx] = true;
    }
  }
  for (const [cx, cy, w, h] of [[12.5, 14.4, 2.2, 1.3], [25.5, 14.1, 2.0, 1.0], [31.5, 13.4, 2.0, 1.0], [8.6, 22.0, 1.8, 1.2]] as Array<[number, number, number, number]>) {
    for (let ty = Math.floor(cy - h / 2); ty <= Math.ceil(cy + h / 2); ty++) {
      for (let tx = Math.floor(cx - w / 2); tx <= Math.ceil(cx + w / 2); tx++) {
        if (inBounds(tx, ty, W, H)) {
          tiles[ty][tx] = hash2(tx, ty, def.seed + 31) > 0.5 ? TILE.COBBLE : TILE.COBBLE_ALT;
          reserved[ty][tx] = true;
        }
      }
    }
  }

  // crystal pond: elliptical water with a sandy shore
  const pond = { x: 35.4, y: 8.2, rx: 5.0, ry: 3.05 };
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const nx = (tx + 0.5 - pond.x) / pond.rx;
      const ny = (ty + 0.5 - pond.y) / pond.ry;
      const d = nx * nx + ny * ny;
      if (d <= 1.0) {
        const wv = hash2(tx >> 1, ty >> 1, def.seed + 41);
        tiles[ty][tx] = wv < 0.34 ? TILE.WATER_A : wv < 0.67 ? TILE.WATER_B : TILE.WATER_C;
        collision[ty][tx] = true;
        reserved[ty][tx] = true;
      } else if (d <= 1.38 && !isWaterTile(tiles[ty][tx])) {
        tiles[ty][tx] = TILE.SAND;
        reserved[ty][tx] = true;
      }
    }
  }
}

function buildForest(def: ZoneDef, tiles: number[][], collision: boolean[][], reserved: boolean[][]): void {
  const W = def.width;
  const H = def.height;
  void collision;
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      const n = hash2(tx >> 1, ty >> 1, def.seed);
      const m = hash2(tx, ty, def.seed + 7);
      let t: number = TILE.FOREST;
      if (n > 0.62) t = TILE.FOREST_LEAF;
      else if (n < 0.3) t = TILE.FOREST_DARK;
      else if (m > 0.93) t = TILE.FOREST_LEAF;
      tiles[ty][tx] = t;
    }
  }
  brushPath(tiles, reserved, [
    [2.4, 16.2], [8.0, 16.0], [12.0, 15.2], [15.0, 12.6], [19.0, 14.0], [23.0, 16.2], [27.0, 14.2],
    [31.0, 16.5], [36.0, 16.2], [42.8, 16.5],
  ], 1.7, TILE.FOREST_PATH, TILE.DIRT_DARK, def.seed + 11);
  brushPath(tiles, reserved, [[25.0, 16.0], [26.0, 19.5], [26.0, 23.8]], 1.5, TILE.FOREST_PATH, TILE.DIRT_DARK, def.seed + 12);
  brushPath(tiles, reserved, [[34.0, 16.2], [36.0, 12.5], [37.6, 9.6], [40.4, 7.4]], 1.5, TILE.FOREST_PATH, TILE.DIRT_DARK, def.seed + 13);
  brushPath(tiles, reserved, [[20.2, 16.2], [20.4, 20.5], [18.2, 23.5], [12.0, 26.8], [11.0, 28.0]], 1.2, TILE.FOREST_PATH, TILE.DIRT_DARK, def.seed + 14);

  // camp clearing
  reserveCircle(reserved, 6.8, 22.2, 2.6);
  for (let ty = 19; ty <= 25; ty++) {
    for (let tx = 4; tx <= 10; tx++) {
      if ((tx + 0.5 - 6.8) ** 2 + (ty + 0.5 - 22.2) ** 2 <= 2.6 * 2.6 && tiles[ty][tx] === TILE.FOREST_DARK) {
        tiles[ty][tx] = TILE.FOREST_LEAF;
      }
    }
  }
  // ruined shrine paving
  if (def.ruins) {
    for (const ruin of def.ruins) {
      for (let ty = ruin.y; ty < ruin.y + ruin.h; ty++) {
        for (let tx = ruin.x; tx < ruin.x + ruin.w; tx++) {
          if (!inBounds(tx, ty, W, H)) continue;
          tiles[ty][tx] = TILE.RUIN_FLOOR;
          reserved[ty][tx] = true;
        }
      }
      reserveRect(reserved, ruin.x - 1, ruin.y - 1, ruin.w + 2, ruin.h + 2);
    }
  }
  // secret glade
  if (def.secretGlade) {
    const g = def.secretGlade;
    for (let ty = g.y; ty < g.y + g.h; ty++) {
      for (let tx = g.x; tx < g.x + g.w; tx++) {
        if (!inBounds(tx, ty, W, H)) continue;
        tiles[ty][tx] = TILE.FOREST_LEAF;
        reserved[ty][tx] = true;
      }
    }
    reserveRect(reserved, g.x - 1, g.y - 1, g.w + 2, g.h + 2);
  }
  // a narrow entry from the path into the glade
  brushPath(tiles, reserved, [[37.4, 10.2], [39.4, 8.6], [40.4, 7.4]], 1.3, TILE.FOREST_PATH, TILE.DIRT_DARK, def.seed + 15);
}

function buildCavern(def: ZoneDef, tiles: number[][], collision: boolean[][], reserved: boolean[][]): void {
  const W = def.width;
  const H = def.height;
  void reserved;
  const floor = fillBools(W, H, false);
  const carve = (x0: number, y0: number, x1: number, y1: number) => {
    for (let ty = Math.max(1, y0); ty <= Math.min(H - 2, y1); ty++) {
      for (let tx = Math.max(1, x0); tx <= Math.min(W - 2, x1); tx++) floor[ty][tx] = true;
    }
  };
  for (const room of def.caveRooms ?? []) carve(room.x0, room.y0, room.x1, room.y1);
  for (const c of def.caveCorridors ?? []) carve(c.x0, c.y0, c.x1, c.y1);
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      if (floor[ty][tx]) {
        const m = hash2(tx, ty, def.seed + 3);
        let t: number = TILE.CAVE;
        if (m > 0.93) t = TILE.CAVE_CRYSTAL;
        else if (m > 0.82) t = TILE.CAVE_MOSS;
        else if (m > 0.66) t = TILE.CAVE_PEBBLE;
        tiles[ty][tx] = t;
        collision[ty][tx] = false;
      } else {
        tiles[ty][tx] = hash2(tx >> 1, ty >> 1, def.seed + 9) > 0.45 ? TILE.CAVE_WALL : TILE.CAVE_WALL_DARK;
        collision[ty][tx] = true;
      }
    }
  }
  // keep the outer frame solid
  for (let tx = 0; tx < W; tx++) {
    collision[0][tx] = true;
    collision[H - 1][tx] = true;
  }
  for (let ty = 0; ty < H; ty++) {
    collision[ty][0] = true;
    collision[ty][W - 1] = true;
  }
}

function scatterProps(
  def: ZoneDef,
  reserved: boolean[][],
  tiles: number[][],
  placed: PropDef[],
  kind: 'trees' | 'bushes' | 'rocks',
  count: number,
): void {
  if (count <= 0) return;
  const W = def.width;
  const H = def.height;
  const rng = seededRandom(def.seed + (kind === 'trees' ? 101 : kind === 'bushes' ? 202 : 303));
  const allowed = def.environment === 'meadow' ? GRASSY_TILES : FOREST_TILES;
  let attempts = 0;
  let made = 0;
  while (made < count && attempts < count * 40) {
    attempts++;
    const tx = 1.4 + rng() * (W - 2.8);
    const ty = 1.6 + rng() * (H - 3.2);
    const ix = Math.floor(tx);
    const iy = Math.floor(ty - 0.1);
    if (!inBounds(ix, iy, W, H)) continue;
    if (!allowed.has(tiles[iy][ix])) continue;
    // check surrounding cells for reserved spots (paths, buildings, spawns...)
    let blocked = false;
    const checkR = kind === 'trees' ? 1.3 : kind === 'bushes' ? 0.85 : 0.95;
    for (let yy = Math.floor(ty - checkR); yy <= Math.ceil(ty + checkR) && !blocked; yy++) {
      for (let xx = Math.floor(tx - checkR); xx <= Math.ceil(tx + checkR); xx++) {
        if (!inBounds(xx, yy, W, H)) continue;
        if (reserved[yy][xx] && (xx + 0.5 - tx) ** 2 + (yy + 0.5 - ty) ** 2 <= checkR * checkR) {
          blocked = true;
          break;
        }
      }
    }
    if (blocked) continue;
    let propKind: string;
    if (kind === 'trees') {
      if (def.environment === 'meadow') propKind = rng() < 0.55 ? 'tree_oak' : 'tree_oak_2';
      else propKind = rng() < 0.58 ? 'tree_oak' : rng() < 0.5 ? 'tree_pine' : 'tree_pine_2';
    } else if (kind === 'bushes') {
      propKind = 'bush';
    } else {
      propKind = rng() < 0.5 ? 'rock' : 'rock_2';
    }
    placed.push({ kind: propKind, x: tx, y: ty, solid: true });
    made++;
    const space = kind === 'trees' ? 0.85 : 0.5;
    reserveCircle(reserved, tx, ty, space);
  }
}

/** Builds a complete zone layout: terrain tiles, collision grid, props and solid rectangles. */
export function buildZoneLayout(zoneId: string): BuiltZone {
  const def = ZONES[zoneId];
  if (!def) throw new Error(`Unknown zone: ${zoneId}`);
  const W = def.width;
  const H = def.height;
  const tiles = fillTiles(W, H, TILE.GRASS);
  const collision = fillBools(W, H, false);
  const reserved = fillBools(W, H, false);

  // water and outer border are always blocked for meadow zones
  if (def.environment === 'meadow') {
    buildMeadow(def, tiles, collision, reserved);
    for (let tx = 0; tx < W; tx++) {
      collision[0][tx] = true;
      collision[H - 1][tx] = true;
    }
    for (let ty = 0; ty < H; ty++) {
      collision[ty][0] = true;
      collision[ty][W - 1] = true;
    }
  } else if (def.environment === 'forest') {
    buildForest(def, tiles, collision, reserved);
  } else {
    buildCavern(def, tiles, collision, reserved);
  }

  const props: PlacedProp[] = [];
  const buildings: BuildingPlacement[] = [];
  const staticRects: Rect[] = [];

  // reserve space around buildings, portals, NPCs, interactables and enemy camps
  for (const b of def.buildings) {
    const rect = buildingRect(b.kind, b.x, b.y);
    buildings.push({ id: b.id, kind: b.kind, px: b.x * TILE_SIZE, py: b.y * TILE_SIZE, rect });
    staticRects.push(rect);
    reserveRect(reserved, b.x - (BUILDING_FOOTPRINTS[b.kind].w + 0.9) / 2, b.y - 2.7, BUILDING_FOOTPRINTS[b.kind].w + 0.9, 3.4);
  }
  for (const portal of def.portals) {
    reserveCircle(reserved, portal.x, portal.y, 2.1);
    // clear a corridor toward the portal from the playable side
    const towardX = portal.x < W / 2 ? portal.x + 2.0 : portal.x - 2.0;
    reserveRect(reserved, Math.min(portal.x, towardX) - 0.8, portal.y - 1.0, Math.abs(towardX - portal.x) + 1.6, 2.0);
  }
  reserveCircle(reserved, def.spawn.x, def.spawn.y, 1.8);
  for (const value of Object.values(def.spawnByPortal ?? {})) reserveCircle(reserved, value.x, value.y, 1.6);
  for (const npc of def.npcs) reserveCircle(reserved, npc.x, npc.y, 1.0);
  for (const chest of def.chests) reserveCircle(reserved, chest.x, chest.y, 1.1);
  for (const res of def.resources) reserveCircle(reserved, res.x, res.y, 0.8);
  for (const enemy of def.enemies) reserveCircle(reserved, enemy.x, enemy.y, 0.9);
  for (const lm of def.landmarks) {
    if (lm.hidden) reserveCircle(reserved, lm.x, lm.y, 0.6);
  }

  // explicit props first
  const explicit: PlacedProp[] = [];
  for (const p of def.props) {
    const placedProp: PlacedProp = { ...p, px: p.x * TILE_SIZE, py: p.y * TILE_SIZE };
    const rect = propRect(p);
    if (rect) {
      placedProp.rect = rect;
      staticRects.push(rect);
      reserveCircle(reserved, p.x, p.y - 0.2, 0.35);
    }
    explicit.push(placedProp);
  }

  // scatter natural props, avoiding everything reserved above
  for (const p of explicit) {
    const spec = PROP_SPECS[p.kind];
    if (spec && spec.w > 0.7) {
      reserveCircle(reserved, p.x, p.y - spec.off - spec.h / 2, Math.max(0.75, spec.w / 2 + 0.35));
    }
  }
  const scattered: PropDef[] = [];
  if (def.environment !== 'cavern') {
    scatterProps(def, reserved, tiles, scattered, 'trees', def.treeCount);
    scatterProps(def, reserved, tiles, scattered, 'bushes', def.bushCount);
    scatterProps(def, reserved, tiles, scattered, 'rocks', def.rockCount);
  }
  for (const p of scattered) {
    const placedProp: PlacedProp = { ...p, px: p.x * TILE_SIZE, py: p.y * TILE_SIZE };
    const rect = propRect(p);
    if (rect) {
      placedProp.rect = rect;
      staticRects.push(rect);
    }
    props.push(placedProp);
  }
  props.push(...explicit);

  // collect water tiles for the wave animation
  const waterTiles: Array<{ x: number; y: number }> = [];
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      if (isWaterTile(tiles[ty][tx])) waterTiles.push({ x: tx, y: ty });
    }
  }

  return { def, tiles, collision, props, buildings, staticRects, waterTiles };
}

export function tileAtWorld(x: number, y: number, _width: number, _height: number): { tx: number; ty: number } {
  return { tx: Math.floor(x / TILE_SIZE), ty: Math.floor(y / TILE_SIZE) };
}

export function isSolidTile(collision: boolean[][], tx: number, ty: number): boolean {
  const h = collision.length;
  const w = collision[0].length;
  if (tx < 0 || ty < 0 || tx >= w || ty >= h) return true;
  return collision[ty][tx];
}
