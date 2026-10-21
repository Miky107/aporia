import { coverageMarksOf, type CoverageMarkEvent } from "@aporia/graph";
import type { StoredInternalEvent } from "./event-store.js";
import { ownerMap, type MemoryTables } from "./tables.js";

/**
 * The coverage ledger of the memory backend (ADR-036 decision 6): the same marks the db writes inside the event
 * transaction. Rows are keyed like the db primary key, so a replayed event adds nothing. The thread comes from the
 * session; an event whose session is unknown produces no marks.
 */
export function createCoverageProjection(
  tables: MemoryTables,
): (event: StoredInternalEvent) => void {
  return (event) => {
    const session = tables.sessions.get(event.sessionId);
    if (session === undefined) return;
    const marks = coverageMarksOf({
      id: event.id,
      type: event.type,
      threadId: session.threadId,
      ts: event.at,
      payload: event.payload,
    });
    const rows = ownerMap(tables.coverage, session.ownerId);
    for (const mark of marks) rows.set(keyOf(mark), mark);
  };
}

function keyOf(mark: CoverageMarkEvent): string {
  return `${mark.eventId}|${mark.conceptKey}|${mark.mark}`;
}
