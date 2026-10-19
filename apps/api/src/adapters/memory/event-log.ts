import type { SessionEvent, SessionEventDraft } from "../../domain/events/event.js";
import type { EventLog } from "../../ports/event-log.js";

/** Append-only in-memory log. Sequence numbers start at 1 for each session. */
export function createMemoryEventLog(): EventLog {
  const bySession = new Map<string, SessionEvent[]>();
  const sessionEvents = (sessionId: string): SessionEvent[] => {
    const existing = bySession.get(sessionId);
    if (existing !== undefined) return existing;
    const created: SessionEvent[] = [];
    bySession.set(sessionId, created);
    return created;
  };
  return {
    append: (draft: SessionEventDraft) => {
      const events = sessionEvents(draft.sessionId);
      const event: SessionEvent = { ...draft, seq: events.length + 1 };
      events.push(event);
      return Promise.resolve(event);
    },
    list: (sessionId) => Promise.resolve([...sessionEvents(sessionId)]),
  };
}
