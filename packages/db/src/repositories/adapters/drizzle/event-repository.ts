import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import type { FieldCipher } from "../../../crypto/field-cipher";
import { open, seal } from "../../../crypto/envelope";
import { projectEvent } from "../../../projections/runner";
import { createDrizzleProjectionStore } from "../../../projections/store/drizzle-store";
import { events } from "../../../schema/interaction/events";
import { recordCoverageInTx } from "./coverage-repository";
import { assertPageLimit } from "../../_shared/keyset";
import { firstOrNull } from "../../_shared/rows";
import { type AporiaTx, withLearnerScope } from "../../_shared/scope";
import { assertUlid } from "../../_shared/ulid";
import type { EventRecord, EventRepository, NewEvent } from "../../ports/event-repository";

type EventRow = typeof events.$inferSelect;

export async function toEvent(row: EventRow, cipher: FieldCipher): Promise<EventRecord> {
  return {
    id: row.id,
    learnerId: row.learnerId,
    sessionId: row.sessionId,
    threadId: row.threadId,
    schemaVersion: row.schemaVersion,
    ts: row.ts,
    type: row.type,
    payload: await open(cipher, row.learnerId, row.payload),
    causationId: row.causationId,
  };
}

// Insert + projection in the caller's transaction. Shared with repositories that emit events (pins).
export async function appendEventInTx(
  tx: AporiaTx,
  cipher: FieldCipher,
  learnerId: string,
  input: NewEvent,
): Promise<EventRecord | null> {
  assertUlid(input.id);
  const rows = await tx
    .insert(events)
    .values({
      id: input.id,
      learnerId,
      sessionId: input.sessionId,
      // Denormalised from the session; an invisible session yields NULL and the RLS check rejects the row.
      threadId: sql`(SELECT thread_id FROM interaction.sessions WHERE id = ${input.sessionId})`,
      type: input.type,
      payload: await seal(cipher, learnerId, input.payload),
      causationId: input.causationId,
    })
    .onConflictDoNothing({ target: events.id })
    .returning();
  const row = firstOrNull(rows);
  if (row === null) {
    return null;
  }
  const record = await toEvent({ ...row, payload: input.payload }, cipher);
  await projectEvent(createDrizzleProjectionStore(tx, cipher), record);
  // Coverage marks (ADR-036 decision 6) are a projection too: same transaction, idempotent by event id.
  await recordCoverageInTx(tx, record);
  return record;
}

// ULIDs sort by creation time, so id order is the order events were appended for this learner.
async function listEventsAfter(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  page: { readonly afterId: string | null; readonly limit: number },
): Promise<EventRecord[]> {
  const limit = assertPageLimit(page.limit);
  if (page.afterId !== null) {
    assertUlid(page.afterId);
  }
  const learnerFilter = eq(events.learnerId, learnerId);
  const where =
    page.afterId === null ? learnerFilter : and(learnerFilter, gt(events.id, page.afterId));
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx.select().from(events).where(where).orderBy(asc(events.id)).limit(limit);
    return Promise.all(rows.map((row) => toEvent(row, cipher)));
  });
}

export function createDrizzleEventRepository(
  db: AporiaDriverDb,
  cipher: FieldCipher,
): EventRepository {
  return {
    append: (learnerId, input) =>
      withLearnerScope(db, learnerId, (tx) => appendEventInTx(tx, cipher, learnerId, input)),

    listBySession: (learnerId, sessionId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select()
          .from(events)
          .where(eq(events.sessionId, sessionId))
          .orderBy(asc(events.id));
        return Promise.all(rows.map((row) => toEvent(row, cipher)));
      }),

    listAfter: (learnerId, afterId, limit) =>
      listEventsAfter(db, cipher, learnerId, { afterId, limit }),
  };
}
