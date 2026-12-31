import { ZONES } from '../data/zones';
import { defaultQuestProgress, defaultQuestStates } from '../data/quests';
import type { ItemId, QuestState, SaveData, ZoneId, ZoneStateSave } from '../types';
import { createNewSaveData, saveSystem } from './SaveSystem';

/**
 * In-memory owner of the current save. Every world change goes through this
 * object so saving a game is a single JSON snapshot of `data`.
 */
export class WorldState {
  readonly slot: number;
  readonly data: SaveData;

  private constructor(slot: number, data: SaveData) {
    this.slot = slot;
    this.data = data;
  }

  static createNew(slot: number): WorldState {
    return new WorldState(slot, createNewSaveData(slot));
  }

  static load(slot: number): WorldState | null {
    const data = saveSystem.loadSlot(slot);
    if (!data) return null;
    saveSystem.sanitize(data);
    return new WorldState(slot, data);
  }

  get player() {
    return this.data.player;
  }

  get world() {
    return this.data.world;
  }

  get zoneId(): ZoneId {
    return this.world.currentZone;
  }

  get zoneState(): ZoneStateSave {
    return this.ensureZone(this.world.currentZone);
  }

  ensureZone(zoneId: ZoneId): ZoneStateSave {
    if (!this.world.zones[zoneId]) {
      this.world.zones[zoneId] = { chests: [], gathered: {}, defeated: {}, discovered: false };
    }
    const z = this.world.zones[zoneId];
    if (!Array.isArray(z.chests)) z.chests = [];
    if (!z.gathered) z.gathered = {};
    if (!z.defeated) z.defeated = {};
    return z;
  }

  /* ----------------------------------------------------------- inventory */
  countItem(id: ItemId): number {
    return this.world.inventory[id] ?? 0;
  }

  addItem(id: ItemId, qty = 1): void {
    if (qty <= 0) return;
    this.world.inventory[id] = (this.world.inventory[id] ?? 0) + qty;
  }

  removeItem(id: ItemId, qty = 1): boolean {
    const have = this.countItem(id);
    if (have < qty) return false;
    const left = have - qty;
    if (left <= 0) delete this.world.inventory[id];
    else this.world.inventory[id] = left;
    return true;
  }

  spendGold(amount: number): boolean {
    if (amount < 0) return false;
    if (this.player.gold < amount) return false;
    this.player.gold -= amount;
    return true;
  }

  addGold(amount: number): void {
    if (amount === 0) return;
    this.player.gold = Math.max(0, this.player.gold + amount);
  }

  /* --------------------------------------------------------------- zones */
  markZoneVisited(zoneId: ZoneId): boolean {
    const z = this.ensureZone(zoneId);
    const first = !z.discovered;
    z.discovered = true;
    if (!this.world.visitedZones.includes(zoneId)) this.world.visitedZones.push(zoneId);
    return first;
  }

  isChestOpened(zoneId: ZoneId, chestId: string): boolean {
    return this.ensureZone(zoneId).chests.includes(chestId);
  }

  markChestOpened(zoneId: ZoneId, chestId: string): void {
    const z = this.ensureZone(zoneId);
    if (!z.chests.includes(chestId)) z.chests.push(chestId);
  }

  isGathered(zoneId: ZoneId, resourceId: string): boolean {
    const z = this.ensureZone(zoneId);
    return z.gathered[resourceId] === this.world.day;
  }

  markGathered(zoneId: ZoneId, resourceId: string): void {
    this.ensureZone(zoneId).gathered[resourceId] = this.world.day;
  }

  isDefeated(zoneId: ZoneId, enemyId: string): boolean {
    const z = this.ensureZone(zoneId);
    return z.defeated[enemyId] === this.world.day;
  }

  markDefeated(zoneId: ZoneId, enemyId: string): void {
    this.ensureZone(zoneId).defeated[enemyId] = this.world.day;
  }

  discoverLandmark(landmarkId: string): boolean {
    if (this.world.discoveredLandmarks.includes(landmarkId)) return false;
    this.world.discoveredLandmarks.push(landmarkId);
    return true;
  }

  /* --------------------------------------------------------------- quests */
  questStatus(id: string): QuestState['status'] {
    this.ensureQuests();
    return this.world.quests[id]?.status ?? 'available';
  }

  setQuestStatus(id: string, status: QuestState['status']): void {
    this.ensureQuests();
    this.world.quests[id] = { status };
  }

  questProgress(id: string): number {
    this.ensureQuests();
    return this.world.questProgress[id] ?? 0;
  }

  setQuestProgress(id: string, value: number): void {
    this.ensureQuests();
    this.world.questProgress[id] = Math.max(0, value);
  }

  private ensureQuests(): void {
    if (!this.world.quests) this.world.quests = defaultQuestStates();
    for (const [id, state] of Object.entries(defaultQuestStates())) {
      if (!this.world.quests[id]) this.world.quests[id] = state;
    }
    if (!this.world.questProgress) this.world.questProgress = defaultQuestProgress();
    for (const id of Object.keys(defaultQuestStates())) {
      if (this.world.questProgress[id] === undefined) this.world.questProgress[id] = 0;
    }
  }

  /* ------------------------------------------------------------ day cycle */
  /** Advances to a new day and clears daily respawn records (enemies, resources). */
  advanceDay(extraDays = 1): void {
    this.world.day += extraDays;
    const day = this.world.day;
    for (const zone of Object.values(this.world.zones)) {
      for (const [id, d] of Object.entries(zone.defeated)) {
        if (d < day) delete zone.defeated[id];
      }
      for (const [id, d] of Object.entries(zone.gathered)) {
        if (d < day) delete zone.gathered[id];
      }
    }
  }

  /** Syncs transient player fields back into the save record. */
  syncPlayer(fields: { x: number; y: number; facing: number; hp: number; maxHp: number; stamina: number; maxStamina: number; level: number; xp: number }): void {
    const p = this.player;
    p.x = Math.round(fields.x);
    p.y = Math.round(fields.y);
    p.facing = fields.facing as SaveData['player']['facing'];
    p.hp = Math.round(fields.hp);
    p.maxHp = Math.round(fields.maxHp);
    p.stamina = Math.round(fields.stamina);
    p.maxStamina = Math.round(fields.maxStamina);
    p.level = fields.level;
    p.xp = fields.xp;
    p.zoneId = this.world.currentZone;
  }

  zoneName(zoneId: ZoneId): string {
    return ZONES[zoneId]?.name ?? zoneId;
  }
}
