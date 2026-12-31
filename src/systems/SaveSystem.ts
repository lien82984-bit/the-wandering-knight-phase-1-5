import { SAVE_VERSION } from '../config/constants';
import { ZONES, DEFAULT_ZONE } from '../data/zones';
import { defaultQuestProgress, defaultQuestStates } from '../data/quests';
import type { Direction, ItemId, SaveData, SlotSummary, ZoneStateSave } from '../types';
import { clamp } from '../utils/math';
import { bus } from './EventBus';

const PREFIX = 'twk.save.slot.';
const ACTIVE_SLOT_KEY = 'twk.activeSlot';
const BACKUP_SUFFIX = '.bak';
export const SAVE_SLOTS = [1, 2, 3] as const;

interface SaveEnvelope {
  version: number;
  checksum: string;
  data: SaveData;
}

function slotKey(slot: number): string {
  return `${PREFIX}${slot}`;
}

/** FNV-1a checksum over the UTF-16 code units of the save JSON. */
function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function emptyZoneState(discovered = false): ZoneStateSave {
  return { chests: [], gathered: {}, defeated: {}, discovered };
}

export function createNewSaveData(slot: number): SaveData {
  const now = Date.now();
  const zone = ZONES[DEFAULT_ZONE];
  const zones: Record<string, ZoneStateSave> = {};
  for (const id of Object.keys(ZONES)) zones[id] = emptyZoneState(id === DEFAULT_ZONE);
  return {
    version: SAVE_VERSION,
    slot,
    createdAt: now,
    updatedAt: now,
    player: {
      zoneId: DEFAULT_ZONE,
      x: zone.spawn.x * 48,
      y: zone.spawn.y * 48,
      facing: 0 as Direction,
      hp: 100,
      maxHp: 100,
      stamina: 100,
      maxStamina: 100,
      level: 1,
      xp: 0,
      gold: 25,
      weaponTier: 0,
      armorTier: 0,
      kills: 0,
    },
    world: {
      currentZone: DEFAULT_ZONE,
      day: 1,
      minutes: 8 * 60,
      inventory: { potion_health: 2, potion_stamina: 1 },
      zones,
      visitedZones: [DEFAULT_ZONE],
      discoveredLandmarks: [],
      quests: defaultQuestStates(),
      questProgress: defaultQuestProgress(),
      playSeconds: 0,
    },
  };
}

/**
 * Migrates older saves forward. Each step only adds fields or converts values,
 * so a save made by an older build keeps working after the game updates.
 */
function migrate(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, any>;
  let version = isFiniteNumber(data.version) ? data.version : 1;

  if (version < 2) {
    // v1 -> v2: equipment tiers, quest tracking, landmark discovery, stamina
    data.player = data.player ?? {};
    data.player.weaponTier = data.player.weaponTier ?? 0;
    data.player.armorTier = data.player.armorTier ?? 0;
    data.player.maxStamina = data.player.maxStamina ?? 100;
    data.player.stamina = data.player.stamina ?? data.player.maxStamina;
    data.player.kills = data.player.kills ?? 0;
    data.world = data.world ?? {};
    data.world.quests = data.world.quests ?? defaultQuestStates();
    data.world.questProgress = data.world.questProgress ?? {};
    for (const qid of Object.keys(defaultQuestStates())) {
      if (!data.world.questProgress[qid]) data.world.questProgress[qid] = 0;
    }
    data.world.discoveredLandmarks = data.world.discoveredLandmarks ?? [];
    data.world.zones = data.world.zones ?? {};
    version = 2;
  }

  data.version = version;
  return data as SaveData;
}

/** Runtime validation. Anything that fails is treated as corrupted data. */
export function validateSaveData(data: unknown): data is SaveData {
  if (!data || typeof data !== 'object') return false;
  const d = data as Partial<SaveData>;
  if (d.version !== SAVE_VERSION) return false;
  if (!isFiniteNumber(d.slot) || d.slot < 1 || d.slot > 3) return false;
  const p = d.player;
  const w = d.world;
  if (!p || !w) return false;
  if (typeof p.zoneId !== 'string' || !ZONES[p.zoneId]) return false;
  if (![p.x, p.y, p.hp, p.maxHp, p.stamina, p.maxStamina, p.level, p.xp, p.gold, p.facing, p.weaponTier, p.armorTier, p.kills].every(isFiniteNumber)) return false;
  if (p.hp < 0 || p.maxHp <= 0 || p.level < 1 || p.gold < 0 || p.weaponTier < 0 || p.weaponTier > 3 || p.armorTier < 0 || p.armorTier > 3) return false;
  if (p.facing < 0 || p.facing > 7 || !Number.isInteger(p.facing)) return false;
  if (typeof w.currentZone !== 'string' || !ZONES[w.currentZone]) return false;
  if (!isFiniteNumber(w.day) || w.day < 1 || !isFiniteNumber(w.minutes) || w.minutes < 0 || w.minutes >= 1440) return false;
  if (!w.inventory || typeof w.inventory !== 'object') return false;
  for (const v of Object.values(w.inventory)) if (!isFiniteNumber(v) || v < 0) return false;
  if (!w.zones || typeof w.zones !== 'object') return false;
  for (const zs of Object.values(w.zones)) {
    if (!zs || !Array.isArray(zs.chests) || typeof zs.gathered !== 'object' || typeof zs.defeated !== 'object') return false;
  }
  if (!Array.isArray(w.visitedZones) || !Array.isArray(w.discoveredLandmarks)) return false;
  if (!w.quests || typeof w.quests !== 'object') return false;
  if (!w.questProgress || typeof w.questProgress !== 'object') return false;
  if (!isFiniteNumber(w.playSeconds) || w.playSeconds < 0) return false;
  return true;
}

function readEnvelope(key: string): SaveData | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const env = JSON.parse(raw) as Partial<SaveEnvelope>;
    if (!env || typeof env !== 'object' || typeof env.checksum !== 'string' || !env.data) return null;
    const dataJson = JSON.stringify(env.data);
    if (checksum(dataJson) !== env.checksum) return null;
    const migrated = migrate(env.data);
    if (!migrated || !validateSaveData(migrated)) return null;
    return migrated;
  } catch {
    return null;
  }
}

class SaveSystem {
  private activeSlot: number | null = null;

  load(): void {
    try {
      const raw = localStorage.getItem(ACTIVE_SLOT_KEY);
      const n = raw ? Number(raw) : NaN;
      this.activeSlot = n >= 1 && n <= 3 ? n : null;
    } catch {
      this.activeSlot = null;
    }
  }

  getActiveSlot(): number | null {
    return this.activeSlot;
  }

  setActiveSlot(slot: number): void {
    this.activeSlot = slot;
    try {
      localStorage.setItem(ACTIVE_SLOT_KEY, String(slot));
    } catch {
      // ignore storage failures; the in-memory active slot still works
    }
  }

  /** Save a slot atomically: the previous valid save is kept as a backup. */
  save(slot: number, data: SaveData): boolean {
    if (slot < 1 || slot > 3) return false;
    try {
      const key = slotKey(slot);
      data.version = SAVE_VERSION;
      data.slot = slot;
      data.updatedAt = Date.now();
      const old = localStorage.getItem(key);
      if (old) localStorage.setItem(key + BACKUP_SUFFIX, old);
      const payload: SaveEnvelope = {
        version: SAVE_VERSION,
        checksum: checksum(JSON.stringify(data)),
        data,
      };
      localStorage.setItem(key, JSON.stringify(payload));
      this.setActiveSlot(slot);
      bus.emit('save:done', { slot, at: data.updatedAt });
      return true;
    } catch (error) {
      bus.emit('save:failed', { reason: error instanceof Error ? error.message : 'unknown storage error' });
      return false;
    }
  }

  loadSlot(slot: number): SaveData | null {
    if (slot < 1 || slot > 3) return null;
    const primary = readEnvelope(slotKey(slot));
    if (primary) return primary;
    // primary missing or damaged: try the last good backup
    const backup = readEnvelope(slotKey(slot) + BACKUP_SUFFIX);
    if (backup) {
      try {
        localStorage.setItem(slotKey(slot), JSON.stringify({ version: SAVE_VERSION, checksum: checksum(JSON.stringify(backup)), data: backup }));
      } catch {
        // loading still succeeds from the backup
      }
      return backup;
    }
    return null;
  }

  hasCorruptedData(slot: number): boolean {
    if (slot < 1 || slot > 3) return false;
    try {
      const raw = localStorage.getItem(slotKey(slot));
      if (!raw) return false;
      return readEnvelope(slotKey(slot)) === null;
    } catch {
      return true;
    }
  }

  getLatestSlot(): number | null {
    if (this.activeSlot && this.loadSlot(this.activeSlot)) return this.activeSlot;
    let best: number | null = null;
    let bestTime = -1;
    for (const slot of SAVE_SLOTS) {
      const data = this.loadSlot(slot);
      if (data && data.updatedAt > bestTime) {
        best = slot;
        bestTime = data.updatedAt;
      }
    }
    return best;
  }

  listSlots(): SlotSummary[] {
    return SAVE_SLOTS.map((slot) => {
      const data = this.loadSlot(slot);
      if (!data) {
        return {
          slot,
          empty: true,
          corrupted: this.hasCorruptedData(slot),
          level: 0,
          zoneName: '',
          day: 0,
          gold: 0,
          playSeconds: 0,
          updatedAt: 0,
        };
      }
      const zone = ZONES[data.world.currentZone];
      return {
        slot,
        empty: false,
        level: data.player.level,
        zoneName: zone ? zone.name : data.world.currentZone,
        day: data.world.day,
        gold: data.player.gold,
        playSeconds: data.world.playSeconds,
        updatedAt: data.updatedAt,
      };
    });
  }

  /** Removes a slot only when the player explicitly overwrites or clears it. */
  clearSlot(slot: number): void {
    if (slot < 1 || slot > 3) return;
    try {
      localStorage.removeItem(slotKey(slot));
      localStorage.removeItem(slotKey(slot) + BACKUP_SUFFIX);
      if (this.activeSlot === slot) this.activeSlot = null;
    } catch {
      // ignore
    }
  }

  /** Clamps numbers after loading so corrupted-but-valid values cannot break play. */
  sanitize(data: SaveData): SaveData {
    const p = data.player;
    p.hp = clamp(p.hp, 0, p.maxHp);
    p.stamina = clamp(p.stamina, 0, p.maxStamina);
    p.level = clamp(Math.floor(p.level), 1, 99);
    p.xp = Math.max(0, Math.floor(p.xp));
    p.gold = Math.max(0, Math.floor(p.gold));
    p.facing = clamp(Math.floor(p.facing), 0, 7) as Direction;
    p.weaponTier = clamp(Math.floor(p.weaponTier), 0, 3);
    p.armorTier = clamp(Math.floor(p.armorTier), 0, 3);
    p.kills = Math.max(0, Math.floor(p.kills));
    const w = data.world;
    w.day = Math.max(1, Math.floor(w.day));
    w.minutes = clamp(w.minutes, 0, 1439);
    w.playSeconds = Math.max(0, w.playSeconds);
    if (!w.zones[w.currentZone]) w.zones[w.currentZone] = emptyZoneState(true);
    if (!w.visitedZones.includes(w.currentZone)) w.visitedZones.push(w.currentZone);
    const inv: Partial<Record<ItemId, number>> = {};
    for (const [id, qty] of Object.entries(w.inventory)) {
      if (typeof qty === 'number' && qty > 0) inv[id as ItemId] = Math.floor(qty);
    }
    w.inventory = inv;
    return data;
  }
}

export const saveSystem = new SaveSystem();
