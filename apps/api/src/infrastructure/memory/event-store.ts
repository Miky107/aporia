import type { SessionEvent } from "@aporia/core/generated";
import type { Clock } from "../../ports/runtime.js";
import type { InternalEvent, SessionEventStore } from "../../ports/session-events.js";

const SCHEMA_VERSION = "1";

export interface MemoryEventStoreOptions {
  readonly clock: Clock;
  /** Called after every internal (non-streamed) event is stored: pin and unpin projections hang here. */
  readonly onRecorded?: ((event: InternalEvent) => void) | undefined;
}

/**
 * Per-session array whose index is `seq` (starts at 0, gap-free). Appends are synchronous, so ordering needs no
 * lock; `after` is a slice, O(limit), never a scan.
 */
export function createMemoryEventStore(options: MemoryEventStoreOptions): SessionEventStore {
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
      const data = { ...draft.data, schemaVersion: SCHEMA_VERSION, seq: log.length, ts: options.clock.now().toISOString() };
      const event = { event: draft.event, data } as SessionEvent;
      log.push(event);
      return Promise.resolve(event);
    },
    after: (sessionId, afterSeq, limit) => {
      const start = Math.max(0, afterSeq + 1);
      return Promise.resolve(logOf(sessionId).slice(start, start + limit));
    },
    record: (event) => {
      options.onRecorded?.(event);
      return Promise.resolve();
    },
  };
}
