import { and, desc, eq, max, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import { threadCurriculumVersions } from "../../../schema/learner/thread_curriculum_versions";
import { firstOrNull } from "../../_shared/rows";
import { type AporiaTx, withLearnerScope } from "../../_shared/scope";
import type {
  CurriculumRepository,
  CurriculumVersionSummary,
  NewCurriculumVersion,
  ThreadCurriculumVersion,
} from "../../ports/curriculum-repository";

type Row = typeof threadCurriculumVersions.$inferSelect;

function toVersion(row: Row): ThreadCurriculumVersion {
  return {
    id: row.id,
    threadId: row.threadId,
    version: row.version,
    inputHash: row.inputHash,
    jobId: row.jobId,
    draft: row.draft,
    compiled: row.compiled,
    createdAt: row.createdAt,
  };
}

async function findByHash(
  tx: AporiaTx,
  learnerId: string,
  threadId: string,
  inputHash: string,
): Promise<Row | null> {
  const rows = await tx
    .select()
    .from(threadCurriculumVersions)
    .where(
      and(
        eq(threadCurriculumVersions.learnerId, learnerId),
        eq(threadCurriculumVersions.threadId, threadId),
        eq(threadCurriculumVersions.inputHash, inputHash),
      ),
    )
    .limit(1);
  return firstOrNull(rows);
}

async function nextVersion(tx: AporiaTx, learnerId: string, threadId: string): Promise<number> {
  const rows = await tx
    .select({ top: max(threadCurriculumVersions.version) })
    .from(threadCurriculumVersions)
    .where(
      and(
        eq(threadCurriculumVersions.learnerId, learnerId),
        eq(threadCurriculumVersions.threadId, threadId),
      ),
    );
  return (rows[0]?.top ?? 0) + 1;
}

async function insertInTx(tx: AporiaTx, learnerId: string, input: NewCurriculumVersion) {
  // Serialises concurrent compiles of one thread so two jobs cannot both take the same version number.
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${input.threadId}::text, 0))`);
  const existing = await findByHash(tx, learnerId, input.threadId, input.inputHash);
  if (existing !== null) {
    return { version: toVersion(existing), created: false };
  }
  const version = await nextVersion(tx, learnerId, input.threadId);
  const rows = await tx
    .insert(threadCurriculumVersions)
    .values({
      learnerId,
      threadId: input.threadId,
      version,
      inputHash: input.inputHash,
      jobId: input.jobId,
      draft: input.draft,
      compiled: input.compiled,
    })
    .returning();
  const row = firstOrNull(rows);
  if (row === null) {
    throw new Error("curriculum version insert returned no row");
  }
  return { version: toVersion(row), created: true };
}

export function createDrizzleCurriculumRepository(db: AporiaDriverDb): CurriculumRepository {
  return {
    insertVersion: (learnerId, input) =>
      withLearnerScope(db, learnerId, (tx) => insertInTx(tx, learnerId, input)),

    latest: (learnerId, threadId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select()
          .from(threadCurriculumVersions)
          .where(
            and(
              eq(threadCurriculumVersions.learnerId, learnerId),
              eq(threadCurriculumVersions.threadId, threadId),
            ),
          )
          .orderBy(desc(threadCurriculumVersions.version))
          .limit(1);
        const row = firstOrNull(rows);
        return row === null ? null : toVersion(row);
      }),

    getVersion: (learnerId, threadId, version) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select()
          .from(threadCurriculumVersions)
          .where(
            and(
              eq(threadCurriculumVersions.learnerId, learnerId),
              eq(threadCurriculumVersions.threadId, threadId),
              eq(threadCurriculumVersions.version, version),
            ),
          )
          .limit(1);
        const row = firstOrNull(rows);
        return row === null ? null : toVersion(row);
      }),

    listVersions: (learnerId, threadId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select({
            id: threadCurriculumVersions.id,
            threadId: threadCurriculumVersions.threadId,
            version: threadCurriculumVersions.version,
            inputHash: threadCurriculumVersions.inputHash,
            jobId: threadCurriculumVersions.jobId,
            createdAt: threadCurriculumVersions.createdAt,
          })
          .from(threadCurriculumVersions)
          .where(
            and(
              eq(threadCurriculumVersions.learnerId, learnerId),
              eq(threadCurriculumVersions.threadId, threadId),
            ),
          )
          .orderBy(desc(threadCurriculumVersions.version));
        const summaries: CurriculumVersionSummary[] = rows;
        return summaries;
      }),
  };
}
