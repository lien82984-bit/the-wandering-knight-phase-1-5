import { circleRect } from '../utils/math';
import type { Rect } from '../world/ZoneLayout';

/** Anything that can answer whether a circle at (x, y) is blocked. */
export interface CollisionWorld {
  readonly widthPx: number;
  readonly heightPx: number;
  isBlocked(x: number, y: number, radius: number): boolean;
  /** Variant restricted to static terrain + props (used for spawn checks). */
  isBlockedStatic(x: number, y: number, radius: number): boolean;
}

/**
 * Shared circle-vs-world collision.
 *
 * The grid covers water and cavern walls. Solid props and buildings are stored
 * as rectangles. Entities move along X and Y separately, which lets them slide
 * smoothly along walls instead of sticking.
 */
export class MovementSystem {
  move(world: CollisionWorld, x: number, y: number, dx: number, dy: number, radius: number): { x: number; y: number; hitX: boolean; hitY: boolean } {
    let nx = x;
    let ny = y;
    let hitX = false;
    let hitY = false;

    // Sub-step long moves (dodge dashes) to prevent tunnelling through thin walls.
    const total = Math.max(Math.abs(dx), Math.abs(dy));
    const steps = Math.max(1, Math.ceil(total / 5));
    const sx = dx / steps;
    const sy = dy / steps;

    for (let i = 0; i < steps; i++) {
      if (sx !== 0) {
        const tryX = nx + sx;
        if (!world.isBlocked(tryX, ny, radius)) nx = tryX;
        else hitX = true;
      }
      if (sy !== 0) {
        const tryY = ny + sy;
        if (!world.isBlocked(nx, tryY, radius)) ny = tryY;
        else hitY = true;
      }
    }
    return { x: nx, y: ny, hitX, hitY };
  }

  movePoint(world: CollisionWorld, x: number, y: number, dx: number, dy: number, radius: number): { x: number; y: number } {
    const r = this.move(world, x, y, dx, dy, radius);
    return { x: r.x, y: r.y };
  }
}

/** Helper used by ZoneManager and layout code to test rect lists. */
export function blockedByRects(x: number, y: number, radius: number, rects: Rect[]): boolean {
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    // cheap broad-phase reject before the circle-rect test
    if (x + radius < r.x || x - radius > r.x + r.w || y + radius < r.y || y - radius > r.y + r.h) continue;
    if (circleRect(x, y, radius, r.x, r.y, r.w, r.h)) return true;
  }
  return false;
}
