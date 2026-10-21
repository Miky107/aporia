import { and, eq, or, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import { learnerConceptLinks } from "../../../schema/graph/concept-links";
import { coverageMarks } from "../../../schema/learner/coverage_marks";
import { threadCurriculumVersions } from "../../../schema/learner/thread_curriculum_versions";
import { type AporiaTx, withLearnerScope } from "../../_shared/scope";

export interface ThreadErasureCounts {
  readonly coverageMarks: number;
  readonly curriculumVersions: number;
  readonly conceptLinks: number;
}

// Removes the derived rows that belong to one thread: coverage marks, curriculum versions and the concept links whose
// suggestion or decision came from one of the thread's events (tagged with the thread, or sent in one of its sessions).
// Events, moments and concept nodes are not touched here; the thread purge (thread-erasure-purge.ts, ADR-025) owns those.
// Runs inside the caller's learner-scoped transaction.
export async function eraseThreadDerivedRows(
  tx: AporiaTx,
  learnerId: string,
  threadId: string,
): Promise<ThreadErasureCounts> {
  const threadEvents = sql`(SELECT id FROM interaction.events WHERE learner_id = ${learnerId} AND (thread_id = ${threadId} OR session_id IN (SELECT id FROM interaction.sessions WHERE learner_id = ${learnerId} AND thread_id = ${threadId})))`;
  const links = await tx
    .delete(learnerConceptLinks)
    .where(
      and(
        eq(learnerConceptLinks.learnerId, learnerId),
        or(
          sql`${learnerConceptLinks.suggestedEventId} IN ${threadEvents}`,
          sql`${learnerConceptLinks.decidedEventId} IN ${threadEvents}`,
        ),
      ),
    )
    .returning({ id: learnerConceptLinks.id });
  const marks = await tx
    .delete(coverageMarks)
    .where(and(eq(coverageMarks.learnerId, learnerId), eq(coverageMarks.threadId, threadId)))
    .returning({ eventId: coverageMarks.eventId });
  const versions = await tx
    .delete(threadCurriculumVersions)
    .where(
      and(
        eq(threadCurriculumVersions.learnerId, learnerId),
        eq(threadCurriculumVersions.threadId, threadId),
      ),
    )
    .returning({ id: threadCurriculumVersions.id });
  return {
    coverageMarks: marks.length,
    curriculumVersions: versions.length,
    conceptLinks: links.length,
  };
}

export function eraseThread(
  db: AporiaDriverDb,
  learnerId: string,
  threadId: string,
): Promise<ThreadErasureCounts> {
  return withLearnerScope(db, learnerId, (tx) => eraseThreadDerivedRows(tx, learnerId, threadId));
}
