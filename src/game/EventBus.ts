import { ItemId } from '../data/items';

export interface GameEvents {
  OnItemUsed: { racerId: string; itemId: ItemId; isLocal: boolean };
  OnLapCompleted: { racerId: string; lap: number; isFinal: boolean; lapTimeMs: number };
  OnKartHit: { racerId: string; kind: string; isLocal: boolean };
  OnRankChanged: { racerId: string; prevRank: number; newRank: number; isLocal: boolean };
  OnSpinBoost: { racerA: string; racerB: string; involvesLocal: boolean };
  OnBulletBill: { racerId: string; isLocal: boolean };
  OnShieldBlock: { racerId: string; isLocal: boolean };
}

type EventHandler<T> = (payload: T) => void;

export class EventBus {
  private listeners = new Map<keyof GameEvents, Set<EventHandler<unknown>>>();

  public on<K extends keyof GameEvents>(event: K, handler: EventHandler<GameEvents[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler as EventHandler<unknown>);
    return () => this.off(event, handler);
  }

  public off<K extends keyof GameEvents>(event: K, handler: EventHandler<GameEvents[K]>): void {
    this.listeners.get(event)?.delete(handler as EventHandler<unknown>);
  }

  public emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        (fn as EventHandler<GameEvents[K]>)(payload);
      } catch {}
    }
  }

  public clear(): void {
    this.listeners.clear();
  }
}
