import Phaser from 'phaser';
import type { EnemyKind } from '../types';

export const KNIGHT_FRAME = 48;
export const KNIGHT_COLS = 20;
export const ENEMY_COLS = 20;

/** Column ranges inside the 20-column character sheets. */
export const CHAR_COLS = {
  idle: { start: 0, end: 3 },
  walk: { start: 4, end: 9 },
  attack: { start: 10, end: 13 },
  hurt: { start: 14, end: 15 },
  death: { start: 16, end: 19 },
} as const;

export const NPC_SPRITES = ['npc_innkeeper', 'npc_blacksmith', 'npc_merchant', 'npc_elder', 'npc_trader'];

export function knightAnim(anim: 'idle' | 'walk' | 'attack' | 'hurt' | 'death', dir: number): string {
  return `knight-${anim}-${dir}`;
}

export function enemyAnim(kind: EnemyKind, anim: 'idle' | 'move' | 'attack' | 'hurt' | 'death'): string {
  return `${kind}-${anim}`;
}

/** Registers every sprite-sheet animation once, in BootScene. */
export function registerAnimations(scene: Phaser.Scene): void {
  const reg = (key: string, texture: string, frames: number[] | { start: number; end: number }, frameRate: number, repeat: number) => {
    if (scene.anims.exists(key)) return;
    const frameList = Array.isArray(frames)
      ? frames.map((f) => ({ key: texture, frame: f }))
      : scene.anims.generateFrameNumbers(texture, { start: frames.start, end: frames.end });
    scene.anims.create({ key, frames: frameList, frameRate, repeat });
  };

  // Knight: 8 rows of directions, 20 columns.
  for (let dir = 0; dir < 8; dir++) {
    const row = dir * KNIGHT_COLS;
    reg(knightAnim('idle', dir), 'knight', { start: row + CHAR_COLS.idle.start, end: row + CHAR_COLS.idle.end }, 5, -1);
    reg(knightAnim('walk', dir), 'knight', { start: row + CHAR_COLS.walk.start, end: row + CHAR_COLS.walk.end }, 11, -1);
    reg(knightAnim('attack', dir), 'knight', { start: row + CHAR_COLS.attack.start, end: row + CHAR_COLS.attack.end }, 14, 0);
    reg(knightAnim('hurt', dir), 'knight', { start: row + CHAR_COLS.hurt.start, end: row + CHAR_COLS.hurt.end }, 10, 0);
    reg(knightAnim('death', dir), 'knight', { start: row + CHAR_COLS.death.start, end: row + CHAR_COLS.death.end }, 9, 0);
  }

  // Enemies: one row of 20 frames each.
  const enemyKinds: EnemyKind[] = ['slime', 'wolf', 'bat'];
  for (const kind of enemyKinds) {
    reg(enemyAnim(kind, 'idle'), kind, CHAR_COLS.idle, 7, -1);
    reg(enemyAnim(kind, 'move'), kind, CHAR_COLS.walk, 12, -1);
    reg(enemyAnim(kind, 'attack'), kind, CHAR_COLS.attack, 13, 0);
    reg(enemyAnim(kind, 'hurt'), kind, CHAR_COLS.hurt, 12, 0);
    reg(enemyAnim(kind, 'death'), kind, CHAR_COLS.death, 7, 0);
  }

  // NPCs: 4 rows (S, W, E, N), 4 columns (idle 0-1, walk 2-3). They idle facing south.
  for (const sprite of NPC_SPRITES) {
    reg(`${sprite}-idle`, sprite, [0, 1], 2.4, -1);
  }
}
