import { randomUUID } from "node:crypto";
import type { SessionEvent } from "@aporia/core/generated";
import type { Clock, IdGenerator } from "../../ports/runtime.js";
import type { InternalEvent, SessionEventStore } from "../../ports/session-events.js";

const SCHEMA_VERSION = "1";
const RANDOM_IDS: IdGenerator = { next: () => randomUUID() };

/** An internal event once stored: it always has its id and the instant it was recorded. */
export interface StoredInternalEvent extends InternalEvent {
  readonly id: string;
  readonly at: Date;
}

export interface MemoryEventStoreOptions {
  readonly clock: Clock;
  /** Assigns the id of an internal event that was recorded without one. Random UUIDs when not given. */
  readonly ids?: IdGenerator | undefined;
  /** Called after every internal (non-streamed) event is stored: pin and unpin projections hang here. */
  readonly onRecorded?: ((event: InternalEvent) => void) | undefined;
  /** Called with every internal event once stored: the learner-wide event log hangs here. */
  readonly onStored?: ((event: StoredInternalEvent) => void) | undefined;
  /** Called with every stored event, streamed or internal, for the coverage ledger (ADR-036 decision 6). */
  readonly onCoverage?: ((event: StoredInternalEvent) => void) | undefined;
}

/**
 * Per-session array whose index is `seq` (starts at 0, gap-free). Appends are synchronous, so ordering needs no
 * lock; `after` is a slice, O(limit), never a scan.
 */
export function createMemoryEventStore(options: MemoryEventStoreOptions): SessionEventStore {
  const ids = options.ids ?? RANDOM_IDS;
  const streamed = new Map<string, SessionEvent[]>();
  const logOf = (sessionId: string): SessionEvent[] => {
    const known = streamed.get(sessionId);
    if (known !== undefined) return known;
    const fresh: SessionEvent[] = [];
    streamed.set(sessionId, fresh);
    return fresh;
  };
  return {
    append: (sessionId, draft) => {
      const log = logOf(sessionId);
      const at = options.clock.now();
      const data = {
        ...draft.data,
        schemaVersion: SCHEMA_VERSION,
        seq: log.length,
        ts: at.toISOString(),
      };
      const event = { event: draft.event, data } as SessionEvent;
      log.push(event);
      options.onCoverage?.({
        sessionId,
        id: RANDOM_IDS.next(),
        type: draft.event,
        payload: data,
        at,
      });
      return Promise.resolve(event);
    },
    after: (sessionId, afterSeq, limit) => {
      const start = Math.max(0, afterSeq + 1);
      return Promise.resolve(logOf(sessionId).slice(start, start + limit));
    },
    record: (event) => {
      options.onRecorded?.(event);
      const stored: StoredInternalEvent = {
        ...event,
        id: event.id ?? ids.next(),
        at: options.clock.now(),
      };
      options.onStored?.(stored);
      options.onCoverage?.(stored);
      return Promise.resolve();
    },
  };
}
