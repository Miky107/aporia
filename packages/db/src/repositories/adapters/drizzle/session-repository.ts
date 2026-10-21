import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import { sessions } from "../../../schema/interaction/sessions";
import { firstOrNull, requireRow } from "../../_shared/rows";
import { withLearnerScope } from "../../_shared/scope";
import { requireVisibleThread } from "../../_shared/visibility";
import type { Session, SessionRepository } from "../../ports/session-repository";

type SessionRow = typeof sessions.$inferSelect;

export function toSession(row: SessionRow): Session {
  return {
    id: row.id,
    threadId: row.threadId,
    learnerId: row.learnerId,
    projectId: row.projectId,
    contractId: row.contractId,
    mode: row.mode,
    autonomy: row.autonomy,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    summary: row.summary,
  };
}

export function createDrizzleSessionRepository(db: AporiaDriverDb): SessionRepository {
  return {
    start: (learnerId, input) =>
      withLearnerScope(db, learnerId, async (tx) => {
        await requireVisibleThread(tx, input.threadId);
        const rows = await tx
          .insert(sessions)
          .values({
            learnerId,
            threadId: input.threadId,
            projectId: input.projectId,
            contractId: input.contractId,
            mode: input.mode,
            autonomy: input.autonomy,
          })
          .returning();
        return toSession(requireRow(rows, "session"));
      }),

    findById: (learnerId, sessionId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select()
          .from(sessions)
          .where(and(eq(sessions.id, sessionId), eq(sessions.learnerId, learnerId)))
          .limit(1);
        const row = firstOrNull(rows);
        return row === null ? null : toSession(row);
      }),

    listByThread: (learnerId, threadId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select()
          .from(sessions)
          .where(and(eq(sessions.threadId, threadId), eq(sessions.learnerId, learnerId)))
          .orderBy(asc(sessions.startedAt));
        return rows.map(toSession);
      }),

    end: (learnerId, sessionId, summary) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .update(sessions)
          .set({ endedAt: sql`now()`, summary })
          .where(
            and(
              eq(sessions.id, sessionId),
              eq(sessions.learnerId, learnerId),
              isNull(sessions.endedAt),
            ),
          )
          .returning();
        return toSession(requireRow(rows, "open session"));
      }),
  };
}
