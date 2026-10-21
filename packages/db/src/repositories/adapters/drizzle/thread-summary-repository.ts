import { and, eq, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import {
  MAX_SUMMARY_SOURCE_EVENTS,
  threadSummaries,
} from "../../../schema/interaction/thread_summaries";
import { assertUuid } from "../../_shared/ids";
import { assertLangTag } from "../../_shared/lang";
import { firstOrNull, requireRow } from "../../_shared/rows";
import { withLearnerScope } from "../../_shared/scope";
import { assertUlid } from "../../_shared/ulid";
import { requireVisibleThread } from "../../_shared/visibility";
import type {
  NewThreadSummary,
  ThreadSummary,
  ThreadSummaryRepository,
} from "../../ports/thread-summary-repository";

type ThreadSummaryRow = typeof threadSummaries.$inferSelect;

function toSummary(row: ThreadSummaryRow): ThreadSummary {
  return {
    threadId: row.threadId,
    text: row.text,
    lang: row.lang,
    sourceEventIds: row.sourceEventIds,
    lastEventId: row.lastEventId,
    updatedAt: row.updatedAt,
  };
}

// The database enforces the same limits (CHECK on source_event_ids); checking here gives the caller a clear error.
function assertSummaryInput(summary: NewThreadSummary): void {
  assertUuid(summary.threadId, "threadId");
  assertLangTag(summary.lang);
  assertUlid(summary.lastEventId);
  if (summary.sourceEventIds.length > MAX_SUMMARY_SOURCE_EVENTS) {
    throw new RangeError(
      `sourceEventIds must hold at most ${String(MAX_SUMMARY_SOURCE_EVENTS)} entries`,
    );
  }
  summary.sourceEventIds.forEach((eventId) => assertUlid(eventId));
}

async function readSummary(
  db: AporiaDriverDb,
  learnerId: string,
  threadId: string,
): Promise<ThreadSummary | null> {
  assertUuid(threadId, "threadId");
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select()
      .from(threadSummaries)
      .where(and(eq(threadSummaries.threadId, threadId), eq(threadSummaries.learnerId, learnerId)))
      .limit(1);
    const row = firstOrNull(rows);
    return row === null ? null : toSummary(row);
  });
}

// FK checks bypass RLS, so the thread visibility check runs first: a summary can only attach to a visible thread.
async function upsertSummary(
  db: AporiaDriverDb,
  learnerId: string,
  summary: NewThreadSummary,
): Promise<ThreadSummary> {
  assertSummaryInput(summary);
  const sourceEventIds = [...summary.sourceEventIds];
  return withLearnerScope(db, learnerId, async (tx) => {
    await requireVisibleThread(tx, summary.threadId);
    const rows = await tx
      .insert(threadSummaries)
      .values({
        threadId: summary.threadId,
        learnerId,
        text: summary.text,
        lang: summary.lang,
        sourceEventIds,
        lastEventId: summary.lastEventId,
      })
      .onConflictDoUpdate({
        target: threadSummaries.threadId,
        set: {
          text: summary.text,
          lang: summary.lang,
          sourceEventIds,
          lastEventId: summary.lastEventId,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    return toSummary(requireRow(rows, "thread summary"));
  });
}

export function createDrizzleThreadSummaryRepository(db: AporiaDriverDb): ThreadSummaryRepository {
  return {
    getThreadSummary: (learnerId, threadId) => readSummary(db, learnerId, threadId),
    upsertThreadSummary: (learnerId, summary) => upsertSummary(db, learnerId, summary),
  };
}
