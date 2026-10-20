import type { Moment } from "@aporia/core/generated";
import type { MomentRef } from "../../domain/moment/moment.js";
import type { MomentPin } from "../../domain/moment/pin.js";
import type { Session } from "../../domain/session/session.js";
import type { Thread } from "../../domain/thread/thread.js";

/** The in-process rows every memory repository shares. Lookups are O(1) maps; lists are per-parent arrays. */
export interface MemoryTables {
  readonly threads: Map<string, Thread>;
  readonly threadsByOwner: Map<string, Thread[]>;
  readonly sessions: Map<string, Session>;
  readonly moments: Map<string, Moment>;
  readonly momentsByThread: Map<string, Moment[]>;
  readonly figCounters: Map<string, number>;
  readonly pins: Map<string, Map<string, MomentPin>>;
}

export function createMemoryTables(): MemoryTables {
  return {
    threads: new Map(),
    threadsByOwner: new Map(),
    sessions: new Map(),
    moments: new Map(),
    momentsByThread: new Map(),
    figCounters: new Map(),
    pins: new Map(),
  };
}

export function appendTo<T>(map: Map<string, T[]>, key: string, value: T): void {
  const list = map.get(key);
  if (list === undefined) map.set(key, [value]);
  else list.push(value);
}

export function toMomentRef(moment: Moment, pinnedName: string | null): MomentRef {
  return {
    id: moment.id,
    threadId: moment.threadId,
    sessionId: moment.sessionId,
    turnId: moment.turnId,
    title: moment.title,
    figNumber: moment.figNumber ?? 0,
    pinnedName,
  };
}
