import { and, eq, sql } from "drizzle-orm";
import {
  type CoverageEventInput,
  type CoverageMark,
  type CoverageMarkSummary,
  coverageMarksOf,
} from "@aporia/graph";
import type { AporiaDriverDb } from "../../../client";
import { coverageMarks } from "../../../schema/learner/coverage_marks";
import { type AporiaTx, withLearnerScope } from "../../_shared/scope";
import type { CoverageRepository } from "../../ports/coverage-repository";

// Writes the marks an event produces, inside the caller's transaction. The primary key makes a second
// append of the same event (replay, retry) a no-op.
export async function recordCoverageInTx(
  tx: AporiaTx,
  event: CoverageEventInput & { readonly learnerId: string },
): Promise<void> {
  const marks = coverageMarksOf(event);
  if (marks.length === 0) {
    return;
  }
  await tx
    .insert(coverageMarks)
    .values(
      marks.map((mark) => ({
        eventId: mark.eventId,
        learnerId: event.learnerId,
        threadId: mark.threadId,
        conceptKey: mark.conceptKey,
        mark: mark.mark,
        recordedAt: mark.at,
      })),
    )
    .onConflictDoNothing();
}

// One row per (concept, mark), so the read is bounded by the concepts of the thread, not by its events.
export function createDrizzleCoverageRepository(db: AporiaDriverDb): CoverageRepository {
  return {
    listForThread: (learnerId, threadId) =>
      withLearnerScope(db, learnerId, async (tx): Promise<CoverageMarkSummary[]> => {
        const rows = await tx
          .select({
            conceptKey: coverageMarks.conceptKey,
            mark: coverageMarks.mark,
            firstAt: sql<Date>`min(${coverageMarks.recordedAt})`.mapWith(coverageMarks.recordedAt),
            lastAt: sql<Date>`max(${coverageMarks.recordedAt})`.mapWith(coverageMarks.recordedAt),
          })
          .from(coverageMarks)
          .where(and(eq(coverageMarks.learnerId, learnerId), eq(coverageMarks.threadId, threadId)))
          .groupBy(coverageMarks.conceptKey, coverageMarks.mark);
        return rows.map((row) => ({
          threadId,
          conceptKey: row.conceptKey,
          mark: row.mark as CoverageMark,
          firstAt: row.firstAt,
          lastAt: row.lastAt,
        }));
      }),
  };
}
