import { and, desc, eq, ne, or, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import { threadSummaries } from "../../../schema/interaction/thread_summaries";
import { threads } from "../../../schema/interaction/threads";
import {
  normalizeSearchQuery,
  plainQuery,
  summaryTextVector,
  threadTitleVector,
} from "../../_shared/fts";
import { assertPageLimit } from "../../_shared/keyset";
import { assertLangTag } from "../../_shared/lang";
import { firstOrNull, requireRow } from "../../_shared/rows";
import { withLearnerScope } from "../../_shared/scope";
import { LIMITS, assertMaxLength } from "../../_shared/validation";
import type { Thread, ThreadMode, ThreadModeSource, ThreadState } from "../../ports/contract-types";
import type { NewThread, ThreadRepository, ThreadSearch } from "../../ports/thread-repository";

type ThreadRow = typeof threads.$inferSelect;
type ActiveThreadState = Exclude<ThreadState, "archived">;

const MODE_SOURCES: readonly ThreadModeSource[] = ["pending", "inferred", "person"];

// The tutor keeps who set the mode in its opaque engine JSON (`stance.source`); anything else reads as pending.
function modeSourceOf(engine: unknown): ThreadModeSource {
  const stance = (engine as { stance?: { source?: unknown } } | null)?.stance;
  const source = MODE_SOURCES.find((s) => s === stance?.source);
  return source ?? "pending";
}

export function toThread(row: ThreadRow): Thread {
  return {
    id: row.id,
    title: row.title,
    mode: row.mode,
    modeSource: modeSourceOf(row.engine),
    state: row.state,
    contractId: row.contractId,
    rootGoalNodeId: row.rootGoalNodeId,
    lastMomentId: row.lastMomentId,
    experimentArm: row.experimentArm,
    lang: row.lang,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function createThread(
  db: AporiaDriverDb,
  learnerId: string,
  input: NewThread,
): Promise<Thread> {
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

async function findThread(
  db: AporiaDriverDb,
  learnerId: string,
  threadId: string,
): Promise<Thread | null> {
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

// Without a state, archived threads are left out. With one, only threads in that state are listed.
async function listThreads(
  db: AporiaDriverDb,
  learnerId: string,
  state: ThreadState | undefined,
): Promise<Thread[]> {
  const stateFilter =
    state === undefined ? ne(threads.state, "archived") : eq(threads.state, state);
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select()
      .from(threads)
      .where(and(eq(threads.learnerId, learnerId), stateFilter))
      .orderBy(desc(threads.updatedAt));
    return rows.map(toThread);
  });
}

async function updateThreadState(
  db: AporiaDriverDb,
  learnerId: string,
  threadId: string,
  state: ActiveThreadState,
): Promise<Thread> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .update(threads)
      .set({ state, updatedAt: sql`now()` })
      .where(
        and(
          eq(threads.id, threadId),
          eq(threads.learnerId, learnerId),
          ne(threads.state, "archived"),
        ),
      )
      .returning();
    return toThread(requireRow(rows, "thread"));
  });
}

async function renameThread(
  db: AporiaDriverDb,
  learnerId: string,
  threadId: string,
  title: string,
): Promise<Thread> {
  return withLearnerScope(db, learnerId, async (tx) => {
    assertMaxLength(title, LIMITS.threadTitle, "thread.title");
    const rows = await tx
      .update(threads)
      .set({ title, updatedAt: sql`now()` })
      .where(
        and(
          eq(threads.id, threadId),
          eq(threads.learnerId, learnerId),
          ne(threads.state, "archived"),
        ),
      )
      .returning();
    return toThread(requireRow(rows, "thread"));
  });
}

// Restores an archived thread. An active thread is read back unchanged, so repeated calls are safe.
async function unarchiveThread(
  db: AporiaDriverDb,
  learnerId: string,
  threadId: string,
): Promise<Thread> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .update(threads)
      .set({ state: "active", archivedAt: null, updatedAt: sql`now()` })
      .where(
        and(
          eq(threads.id, threadId),
          eq(threads.learnerId, learnerId),
          eq(threads.state, "archived"),
        ),
      )
      .returning();
    if (rows.length > 0) return toThread(requireRow(rows, "thread"));
    const current = await tx
      .select()
      .from(threads)
      .where(and(eq(threads.id, threadId), eq(threads.learnerId, learnerId)));
    return toThread(requireRow(current, "thread"));
  });
}

// Idempotent: keeps the first archived_at value on repeated calls.
async function archiveThread(
  db: AporiaDriverDb,
  learnerId: string,
  threadId: string,
): Promise<Thread> {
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

async function readThreadEngine(
  db: AporiaDriverDb,
  learnerId: string,
  threadId: string,
): Promise<unknown> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select({ engine: threads.engine })
      .from(threads)
      .where(and(eq(threads.id, threadId), eq(threads.learnerId, learnerId)))
      .limit(1);
    return firstOrNull(rows)?.engine ?? null;
  });
}

async function saveThreadEngine(
  db: AporiaDriverDb,
  learnerId: string,
  threadId: string,
  { engine, mode }: { engine: Record<string, unknown>; mode?: ThreadMode | undefined },
): Promise<void> {
  await withLearnerScope(db, learnerId, async (tx) => {
    await tx
      .update(threads)
      .set(mode === undefined ? { engine } : { engine, mode })
      .where(and(eq(threads.id, threadId), eq(threads.learnerId, learnerId)));
  });
}

async function updateThreadLang(
  db: AporiaDriverDb,
  learnerId: string,
  threadId: string,
  lang: string,
): Promise<Thread> {
  assertLangTag(lang);
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .update(threads)
      .set({ lang, updatedAt: sql`now()` })
      .where(
        and(
          eq(threads.id, threadId),
          eq(threads.learnerId, learnerId),
          ne(threads.state, "archived"),
        ),
      )
      .returning();
    return toThread(requireRow(rows, "thread"));
  });
}

// The FTS expressions match the GIN indexes in migration 0014 (see _shared/fts.ts). Summaries join on the learner too,
// so a left join never reads another learner's summary.
async function searchThreads(
  db: AporiaDriverDb,
  learnerId: string,
  input: ThreadSearch,
): Promise<Thread[]> {
  const query = normalizeSearchQuery(input.query);
  const limit = assertPageLimit(input.limit);
  const stateFilter =
    input.state === undefined ? ne(threads.state, "archived") : eq(threads.state, input.state);
  const titleMatches = sql`${threadTitleVector(threads.title)} @@ ${plainQuery(query)}`;
  const summaryMatches = sql`${summaryTextVector(threadSummaries.text)} @@ ${plainQuery(query)}`;
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select({ thread: threads })
      .from(threads)
      .leftJoin(
        threadSummaries,
        and(eq(threadSummaries.threadId, threads.id), eq(threadSummaries.learnerId, learnerId)),
      )
      .where(and(eq(threads.learnerId, learnerId), stateFilter, or(titleMatches, summaryMatches)))
      .orderBy(desc(threads.updatedAt), desc(threads.id))
      .limit(limit);
    return rows.map((row) => toThread(row.thread));
  });
}

export function createDrizzleThreadRepository(db: AporiaDriverDb): ThreadRepository {
  return {
    create: (learnerId, input) => createThread(db, learnerId, input),
    findById: (learnerId, threadId) => findThread(db, learnerId, threadId),
    listByLearner: (learnerId, options) => listThreads(db, learnerId, options?.state),
    setState: (learnerId, threadId, state) => updateThreadState(db, learnerId, threadId, state),
    rename: (learnerId, threadId, title) => renameThread(db, learnerId, threadId, title),
    archive: (learnerId, threadId) => archiveThread(db, learnerId, threadId),
    unarchive: (learnerId, threadId) => unarchiveThread(db, learnerId, threadId),
    readEngine: (learnerId, threadId) => readThreadEngine(db, learnerId, threadId),
    saveEngine: (learnerId, threadId, engine, mode) =>
      saveThreadEngine(db, learnerId, threadId, { engine, mode }),
    setLang: (learnerId, threadId, lang) => updateThreadLang(db, learnerId, threadId, lang),
    search: (learnerId, input) => searchThreads(db, learnerId, input),
  };
}
