import type { LearnerEvent, LearnerEventLog } from "../../ports/learner-events.js";
import type { StoredInternalEvent } from "./event-store.js";
import { appendTo, type MemoryTables } from "./tables.js";

/**
 * Logs every stored event under the owner of its session. The thread comes from the session too, so an event whose
 * session is unknown is not logged.
 */
export function createLearnerEventRecorder(
  tables: MemoryTables,
): (event: StoredInternalEvent) => void {
  return (event) => {
    const session = tables.sessions.get(event.sessionId);
    if (session === undefined) return;
    appendTo(tables.learnerEvents, session.ownerId, {
      id: event.id,
      sessionId: event.sessionId,
      threadId: session.threadId,
      createdAt: event.at,
      type: event.type,
      payload: event.payload,
    });
  };
}

/** Insertion order stands in for id order: the db sorts ULIDs, which are generated in the same order. */
export function createMemoryLearnerEventLog(tables: MemoryTables): LearnerEventLog {
  return {
    listAfter: (ownerId, afterId, limit) => {
      const events = tables.learnerEvents.get(ownerId) ?? [];
      const start = afterId === null ? 0 : positionAfter(events, afterId);
      return Promise.resolve(events.slice(start, start + limit));
    },
  };
}

function positionAfter(events: readonly LearnerEvent[], id: string): number {
  const index = events.findIndex((event) => event.id === id);
  // An unknown cursor reads from the start. The projection is idempotent, so a re-read adds nothing.
  return index < 0 ? 0 : index + 1;
}
