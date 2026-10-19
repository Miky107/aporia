import { asc, eq } from "drizzle-orm";
import type { AporiaDb } from "../../../client";
import { events } from "../../../schema/interaction/events";
import { firstOrNull } from "../../_shared/rows";
import { withLearnerScope } from "../../_shared/scope";
import { assertUlid } from "../../_shared/ulid";
import type { EventRecord, EventRepository } from "../../ports/event-repository";

type EventRow = typeof events.$inferSelect;

export function toEvent(row: EventRow): EventRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    ts: row.ts,
    type: row.type,
    payload: row.payload,
    causationId: row.causationId,
  };
}

export function createDrizzleEventRepository(db: AporiaDb): EventRepository {
  return {
    append: (learnerId, input) =>
      withLearnerScope(db, learnerId, async (tx) => {
        assertUlid(input.id);
        const rows = await tx
          .insert(events)
          .values({
            id: input.id,
            sessionId: input.sessionId,
            type: input.type,
            payload: input.payload,
            causationId: input.causationId,
          })
          .onConflictDoNothing({ target: events.id })
          .returning();
        const row = firstOrNull(rows);
        return row === null ? null : toEvent(row);
      }),

    listBySession: (learnerId, sessionId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select()
          .from(events)
          .where(eq(events.sessionId, sessionId))
          .orderBy(asc(events.id));
        return rows.map(toEvent);
      }),
  };
}
