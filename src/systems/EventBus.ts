import type { NpcInfo, SettingsData } from '../types';

export interface GameEvents {
  'ui:toast': { text: string; tone?: 'info' | 'good' | 'gold' | 'danger' };
  'ui:prompt': { label: string | null };
  'ui:npc': NpcInfo | null;
  'ui:player-died': Record<string, never>;
  'ui:damage-flash': Record<string, never>;
  'ui:open-map': Record<string, never>;
  'ui:blocking-changed': { blocking: boolean };
  'ui:close-panels': Record<string, never>;
  'ui:state-changed': Record<string, never>;
  'zone:entered': { zoneId: string; name: string; subtitle: string };
  'day:changed': { day: number };
  'player:levelup': { level: number };
  'quest:updated': Record<string, never>;
  'settings:changed': SettingsData;
  'save:done': { slot: number; at: number };
  'save:failed': { reason: string };
  'combat:hit': { x: number; y: number; crit: boolean };
}

type Handler<T> = (payload: T) => void;

/** Small typed event bus. It has no Phaser dependency so systems stay decoupled. */
class EventBus {
  private listeners = new Map<keyof GameEvents, Set<Handler<never>>>();

  on<K extends keyof GameEvents>(event: K, handler: Handler<GameEvents[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler as Handler<never>);
    return () => this.off(event, handler);
  }

  off<K extends keyof GameEvents>(event: K, handler: Handler<GameEvents[K]>): void {
    this.listeners.get(event)?.delete(handler as Handler<never>);
  }

  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const handler of Array.from(set)) {
      (handler as Handler<GameEvents[K]>)(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}

export const bus = new EventBus();
