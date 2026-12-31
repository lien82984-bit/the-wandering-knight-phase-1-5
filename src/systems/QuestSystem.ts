import { QUESTS } from '../data/quests';
import { ITEMS } from '../data/items';
import type { ItemId, QuestDef } from '../types';
import { bus } from './EventBus';
import type { WorldState } from './WorldState';

/**
 * Small quest tracker for Elder Rowan's tasks. Progress is persisted in the
 * save file. Quests complete when their counter reaches the target, then the
 * player claims the reward from the elder.
 */
export class QuestSystem {
  private world: WorldState;
  private grantXp: (amount: number) => void;

  constructor(world: WorldState, grantXp: (amount: number) => void) {
    this.world = world;
    this.grantXp = grantXp;
  }

  get defs(): QuestDef[] {
    return QUESTS;
  }

  progress(id: string): number {
    return this.world.questProgress(id);
  }

  status(id: string): 'available' | 'active' | 'completed' | 'claimed' {
    return this.world.questStatus(id);
  }

  accept(id: string): boolean {
    const def = QUESTS.find((q) => q.id === id);
    if (!def || this.status(id) !== 'available') return false;
    this.world.setQuestStatus(id, 'active');
    // Exploration quests may already be satisfied when accepted.
    if (def.type === 'explore' && this.world.world.visitedZones.includes(def.target)) {
      this.world.setQuestProgress(id, def.count);
    }
    if (def.type === 'gather') {
      // Gathering counts only the herbs collected after the quest is accepted,
      // so an existing stockpile does not instantly complete it.
      this.world.setQuestProgress(id, Math.min(this.progress(id), def.count));
    }
    this.refreshCompletion(id, def);
    bus.emit('quest:updated', {});
    return true;
  }

  claim(id: string): boolean {
    const def = QUESTS.find((q) => q.id === id);
    if (!def || this.status(id) !== 'completed') return false;
    this.world.setQuestStatus(id, 'claimed');
    this.world.addGold(def.rewardGold);
    if (def.rewardItems) {
      for (const [itemId, qty] of Object.entries(def.rewardItems)) {
        if (qty) this.world.addItem(itemId as ItemId, qty);
      }
    }
    this.grantXp(def.rewardXp);
    bus.emit('quest:updated', {});
    bus.emit('ui:toast', { text: `Quest complete: ${def.title} (+${def.rewardGold} gold)`, tone: 'gold' });
    return true;
  }

  onEnemyKilled(kind: string): void {
    let changed = false;
    for (const def of QUESTS) {
      if (def.type !== 'kill' || def.target !== kind) continue;
      if (this.status(def.id) !== 'active') continue;
      const next = Math.min(def.count, this.progress(def.id) + 1);
      this.world.setQuestProgress(def.id, next);
      this.refreshCompletion(def.id, def);
      changed = true;
    }
    if (changed) bus.emit('quest:updated', {});
  }

  onItemGathered(item: ItemId): void {
    let changed = false;
    for (const def of QUESTS) {
      if (def.type !== 'gather' || def.target !== item) continue;
      if (this.status(def.id) !== 'active') continue;
      const next = Math.min(def.count, this.progress(def.id) + 1);
      this.world.setQuestProgress(def.id, next);
      this.refreshCompletion(def.id, def);
      changed = true;
    }
    if (changed) bus.emit('quest:updated', {});
  }

  onZoneVisited(zoneId: string): void {
    let changed = false;
    for (const def of QUESTS) {
      if (def.type !== 'explore' || def.target !== zoneId) continue;
      if (this.status(def.id) === 'available') continue;
      const next = Math.min(def.count, this.progress(def.id) + 1);
      this.world.setQuestProgress(def.id, next);
      if (this.status(def.id) === 'active') this.refreshCompletion(def.id, def);
      changed = true;
    }
    if (changed) bus.emit('quest:updated', {});
  }

  private refreshCompletion(id: string, def: QuestDef): void {
    if (this.progress(id) >= def.count && this.status(id) === 'active') {
      this.world.setQuestStatus(id, 'completed');
      bus.emit('ui:toast', { text: `Quest ready to claim: ${def.title}`, tone: 'gold' });
    }
  }

  describeReward(def: QuestDef): string {
    const parts = [`${def.rewardGold} gold`, `${def.rewardXp} XP`];
    if (def.rewardItems) {
      for (const [itemId, qty] of Object.entries(def.rewardItems)) {
        if (qty) parts.push(`${qty} ${ITEMS[itemId as ItemId].name}`);
      }
    }
    return parts.join(', ');
  }
}
