import { GAME_MINUTES_PER_SECOND, MINUTES_PER_DAY } from '../config/constants';
import type { Environment, WorldSave } from '../types';
import { clamp, formatTime } from '../utils/math';
import { bus } from './EventBus';
import type { WorldState } from './WorldState';

export type DayPhaseId = 'morning' | 'noon' | 'evening' | 'night';

export interface TimeLook {
  phase: DayPhaseId;
  phaseLabel: string;
  clock: string;
  /** Multiply tint for the scene (0xffffff = unchanged). */
  ambientColor: number;
  /** 0 = bright daylight, 1 = full night/cavern. Controls light halos. */
  darkness: number;
}

/** Colour keyframes across the day (minute, multiply tint). */
const AMBIENT_KEYS: Array<{ m: number; c: number }> = [
  { m: 0, c: 0x3b4a86 },
  { m: 300, c: 0x46508a },
  { m: 390, c: 0xcf9a86 },
  { m: 480, c: 0xfff0dc },
  { m: 720, c: 0xffffff },
  { m: 1020, c: 0xfff2de },
  { m: 1110, c: 0xf2a878 },
  { m: 1230, c: 0x75609a },
  { m: 1320, c: 0x46508a },
  { m: 1440, c: 0x3b4a86 },
];

/** Darkness curve across the day (0..1). */
const DARK_KEYS: Array<{ m: number; v: number }> = [
  { m: 0, v: 0.92 },
  { m: 300, v: 0.85 },
  { m: 390, v: 0.45 },
  { m: 450, v: 0.12 },
  { m: 540, v: 0.0 },
  { m: 990, v: 0.0 },
  { m: 1080, v: 0.22 },
  { m: 1170, v: 0.62 },
  { m: 1260, v: 0.9 },
  { m: 1440, v: 0.92 },
];

function hexToRgb(c: number): [number, number, number] {
  return [(c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff];
}

function mixColor(a: number, b: number, t: number): number {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

function sampleColor(minutes: number): number {
  for (let i = 0; i < AMBIENT_KEYS.length - 1; i++) {
    const a = AMBIENT_KEYS[i];
    const b = AMBIENT_KEYS[i + 1];
    if (minutes >= a.m && minutes <= b.m) {
      const t = (minutes - a.m) / Math.max(1, b.m - a.m);
      return mixColor(a.c, b.c, t);
    }
  }
  return 0xffffff;
}

function sampleDarkness(minutes: number): number {
  for (let i = 0; i < DARK_KEYS.length - 1; i++) {
    const a = DARK_KEYS[i];
    const b = DARK_KEYS[i + 1];
    if (minutes >= a.m && minutes <= b.m) {
      const t = (minutes - a.m) / Math.max(1, b.m - a.m);
      return clamp(a.v + (b.v - a.v) * t, 0, 1);
    }
  }
  return 0;
}

export function phaseForMinutes(minutes: number): { id: DayPhaseId; label: string } {
  const m = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  if (m >= 20 * 60 || m < 6 * 60) return { id: 'night', label: 'Night' };
  if (m < 11 * 60 + 30) return { id: 'morning', label: 'Morning' };
  if (m < 17 * 60) return { id: 'noon', label: 'Noon' };
  return { id: 'evening', label: 'Evening' };
}

/** Day/night cycle. Time is stored in the save and keeps running across zones. */
export class TimeSystem {
  private world: WorldState;
  private elapsedCarry = 0;

  constructor(world: WorldState) {
    this.world = world;
  }

  get day(): number {
    return this.world.world.day;
  }

  get minutes(): number {
    return this.world.world.minutes;
  }

  get clock(): string {
    return formatTime(this.world.world.minutes);
  }

  get phase(): { id: DayPhaseId; label: string } {
    return phaseForMinutes(this.world.world.minutes);
  }

  /** Advances time. Returns true when the date rolled over. */
  update(deltaMs: number, active = true): boolean {
    if (!active) return false;
    this.elapsedCarry += (deltaMs / 1000) * GAME_MINUTES_PER_SECOND;
    this.world.world.playSeconds += deltaMs / 1000;
    if (this.elapsedCarry < 0.01) return false;
    const add = this.elapsedCarry;
    this.elapsedCarry = 0;
    const w = this.world.world;
    w.minutes += add;
    if (w.minutes >= MINUTES_PER_DAY) {
      w.minutes -= MINUTES_PER_DAY;
      w.minutes = Math.max(0, w.minutes);
      this.world.advanceDay(1);
      bus.emit('day:changed', { day: w.day });
      return true;
    }
    return false;
  }

  /** Rests at the inn: moves clock to 07:00 of the next day (or same day if before 07:00). */
  restUntilMorning(): void {
    const w = this.world.world;
    w.minutes = 7 * 60;
    this.world.advanceDay(1);
    bus.emit('day:changed', { day: w.day });
  }

  getLook(environment: Environment): TimeLook {
    const m = this.world.world.minutes;
    const phase = phaseForMinutes(m);
    if (environment === 'cavern') {
      const timeTint = sampleColor(m);
      // caves stay dim; the surface clock tints the ambient just a little
      const cave = 0x4a527e;
      return {
        phase: phase.id,
        phaseLabel: phase.label,
        clock: this.clock,
        ambientColor: mixColor(cave, timeTint, 0.12),
        darkness: 0.84,
      };
    }
    return {
      phase: phase.id,
      phaseLabel: phase.label,
      clock: this.clock,
      ambientColor: sampleColor(m),
      darkness: sampleDarkness(m),
    };
  }
}

export function worldClockFromSave(world: WorldSave): string {
  return formatTime(world.minutes);
}
