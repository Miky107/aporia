import { and, desc, eq, ne, sql } from "drizzle-orm";
import type { AporiaDb } from "../../../client";
import { threads } from "../../../schema/interaction/threads";
import { firstOrNull, requireRow } from "../../_shared/rows";
import { withLearnerScope } from "../../_shared/scope";
import { LIMITS, assertMaxLength } from "../../_shared/validation";
import type { Thread, ThreadState } from "../../ports/contract-types";
import type { NewThread, ThreadRepository } from "../../ports/thread-repository";

type ThreadRow = typeof threads.$inferSelect;
type ActiveThreadState = Exclude<ThreadState, "archived">;

export function toThread(row: ThreadRow): Thread {
  return {
    id: row.id,
    title: row.title,
    mode: row.mode,
    state: row.state,
    contractId: row.contractId,
    rootGoalNodeId: row.rootGoalNodeId,
    lastMomentId: row.lastMomentId,
    experimentArm: row.experimentArm,
    createdAt: row.createdAt,
  };
}

async function createThread(db: AporiaDb, learnerId: string, input: NewThread): Promise<Thread> {
  return withLearnerScope(db, learnerId, async (tx) => {
    assertMaxLength(input.title, LIMITS.threadTitle, "thread.title");
    const rows = await tx
      .insert(threads)
      .values({
        learnerId,
        title: input.title,
        mode: input.mode,
        contractId: input.contractId,
        experimentArm: input.experimentArm,
      })
      .returning();
    return toThread(requireRow(rows, "thread"));
  });
}

async function findThread(db: AporiaDb, learnerId: string, threadId: string): Promise<Thread | null> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select()
      .from(threads)
      .where(and(eq(threads.id, threadId), eq(threads.learnerId, learnerId)))
      .limit(1);
    const row = firstOrNull(rows);
    return row === null ? null : toThread(row);
  });
}

async function listThreads(db: AporiaDb, learnerId: string): Promise<Thread[]> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select()
      .from(threads)
      .where(and(eq(threads.learnerId, learnerId), ne(threads.state, "archived")))
      .orderBy(desc(threads.updatedAt));
    return rows.map(toThread);
  });
}

async function updateThreadState(
  db: AporiaDb,
  learnerId: string,
  threadId: string,
  state: ActiveThreadState,
): Promise<Thread> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .update(threads)
      .set({ state, updatedAt: sql`now()` })
      .where(
        and(eq(threads.id, threadId), eq(threads.learnerId, learnerId), ne(threads.state, "archived")),
      )
      .returning();
    return toThread(requireRow(rows, "thread"));
  });
}

// Idempotent: keeps the first archived_at value on repeated calls.
async function archiveThread(db: AporiaDb, learnerId: string, threadId: string): Promise<Thread> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .update(threads)
      .set({
        state: "archived",
        archivedAt: sql`coalesce(${threads.archivedAt}, now())`,
        updatedAt: sql`now()`,
      })
      .where(and(eq(threads.id, threadId), eq(threads.learnerId, learnerId)))
      .returning();
    return toThread(requireRow(rows, "thread"));
  });
}

export function createDrizzleThreadRepository(db: AporiaDb): ThreadRepository {
  return {
    create: (learnerId, input) => createThread(db, learnerId, input),
    findById: (learnerId, threadId) => findThread(db, learnerId, threadId),
    listByLearner: (learnerId) => listThreads(db, learnerId),
    setState: (learnerId, threadId, state) => updateThreadState(db, learnerId, threadId, state),
    archive: (learnerId, threadId) => archiveThread(db, learnerId, threadId),
  };
}
