import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import type { FieldCipher } from "../../../crypto/field-cipher";
import { open, seal } from "../../../crypto/envelope";
import { moments } from "../../../schema/interaction/moments";
import { threads } from "../../../schema/interaction/threads";
import {
  type Keyed,
  type KeysetPosition,
  assertPageLimit,
  keysetAfter,
  readCursor,
  takePage,
} from "../../_shared/keyset";
import { firstOrNull, requireRow } from "../../_shared/rows";
import { type AporiaTx, withLearnerScope } from "../../_shared/scope";
import { LIMITS, assertMaxLength } from "../../_shared/validation";
import { lockVisibleThread, requireSessionInThread } from "../../_shared/visibility";
import type { Moment } from "../../ports/contract-types";
import type { Page, PageRequest } from "../../ports/pagination";
import type { MomentRepository, MomentTitle, NewMoment } from "../../ports/moment-repository";

type MomentRow = typeof moments.$inferSelect;

export async function toMoment(
  row: MomentRow,
  cipher: FieldCipher,
  learnerId: string,
): Promise<Moment> {
  return {
    id: row.id,
    threadId: row.threadId,
    sessionId: row.sessionId,
    parentMomentId: row.parentMomentId,
    turnId: row.turnEventId,
    title: row.title,
    figNumber: row.figNumber,
    thumbRef: row.thumbRef,
    spec: await open(cipher, learnerId, row.spec),
    userParams: row.userParams,
    createdAt: row.createdAt,
  };
}

// Runs under the thread row lock taken by append(), so max + 1 cannot race.
async function nextFigNumber(tx: AporiaTx, threadId: string): Promise<number> {
  const rows = await tx
    .select({ next: sql<number>`(coalesce(max(${moments.figNumber}), 0) + 1)::int` })
    .from(moments)
    .where(eq(moments.threadId, threadId));
  return requireRow(rows, "moment sequence").next;
}

async function insertMoment(
  tx: AporiaTx,
  input: NewMoment,
  figNumber: number,
  sealedSpec: unknown,
): Promise<MomentRow> {
  const rows = await tx
    .insert(moments)
    .values({
      threadId: input.threadId,
      sessionId: input.sessionId,
      parentMomentId: input.parentMomentId,
      turnEventId: input.turnId,
      figNumber,
      title: input.title,
      spec: sealedSpec as NewMoment["spec"],
      userParams: input.userParams,
      thumbRef: input.thumbRef,
    })
    .returning();
  return requireRow(rows, "moment");
}

async function appendMoment(
  tx: AporiaTx,
  cipher: FieldCipher,
  learnerId: string,
  input: NewMoment,
): Promise<Moment> {
  assertMaxLength(input.title, LIMITS.momentTitle, "moment.title");
  await lockVisibleThread(tx, input.threadId);
  await requireSessionInThread(tx, input.sessionId, input.threadId);
  const figNumber = await nextFigNumber(tx, input.threadId);
  const row = await insertMoment(tx, input, figNumber, await seal(cipher, learnerId, input.spec));
  await tx
    .update(threads)
    .set({ lastMomentId: row.id, updatedAt: sql`now()` })
    .where(eq(threads.id, input.threadId));
  return toMoment(row, cipher, learnerId);
}

// Newest first. The cursor's timestamp is created_at as Postgres text, so no microseconds are lost between pages.
type MomentPageQuery = PageRequest & { readonly threadId: string };

async function fetchMomentPage(
  tx: AporiaTx,
  threadId: string,
  position: KeysetPosition | null,
  limit: number,
): Promise<Keyed<MomentRow>[]> {
  const threadFilter = eq(moments.threadId, threadId);
  const where =
    position === null
      ? threadFilter
      : and(
          threadFilter,
          keysetAfter({ at: moments.createdAt, id: moments.id, idKind: "uuid" }, position, "desc"),
        );
  return tx
    .select({ row: moments, at: sql<string>`${moments.createdAt}::text` })
    .from(moments)
    .where(where)
    .orderBy(desc(moments.createdAt), desc(moments.id))
    .limit(limit + 1);
}

async function listMomentPage(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  query: MomentPageQuery,
): Promise<Page<Moment>> {
  const limit = assertPageLimit(query.limit);
  const position = readCursor(query.cursor, "uuid");
  return withLearnerScope(db, learnerId, async (tx) => {
    const { kept, nextCursor } = takePage(
      await fetchMomentPage(tx, query.threadId, position, limit),
      limit,
    );
    const items = await Promise.all(kept.map((entry) => toMoment(entry.row, cipher, learnerId)));
    return { items, nextCursor };
  });
}

async function findLatestMoment(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  threadId: string,
): Promise<Moment | null> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select()
      .from(moments)
      .where(eq(moments.threadId, threadId))
      .orderBy(desc(moments.createdAt), desc(moments.id))
      .limit(1);
    const row = firstOrNull(rows);
    return row === null ? null : toMoment(row, cipher, learnerId);
  });
}

// One query for many titles. Titles are not sealed, so no cipher is involved.
async function listMomentTitles(
  db: AporiaDriverDb,
  learnerId: string,
  momentIds: readonly string[],
): Promise<MomentTitle[]> {
  if (momentIds.length === 0) return [];
  return withLearnerScope(db, learnerId, async (tx) =>
    tx
      .select({ id: moments.id, title: moments.title })
      .from(moments)
      .where(inArray(moments.id, [...momentIds])),
  );
}

export function createDrizzleMomentRepository(
  db: AporiaDriverDb,
  cipher: FieldCipher,
): MomentRepository {
  return {
    append: (learnerId, input) =>
      withLearnerScope(db, learnerId, (tx) => appendMoment(tx, cipher, learnerId, input)),

    findById: (learnerId, momentId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx.select().from(moments).where(eq(moments.id, momentId)).limit(1);
        const row = firstOrNull(rows);
        return row === null ? null : toMoment(row, cipher, learnerId);
      }),

    listTitles: (learnerId, momentIds) => listMomentTitles(db, learnerId, momentIds),

    listByThread: (learnerId, threadId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select()
          .from(moments)
          .where(eq(moments.threadId, threadId))
          .orderBy(asc(moments.figNumber));
        return Promise.all(rows.map((row) => toMoment(row, cipher, learnerId)));
      }),

    listPageByThread: (learnerId, threadId, request) =>
      listMomentPage(db, cipher, learnerId, { ...request, threadId }),

    latestByThread: (learnerId, threadId) => findLatestMoment(db, cipher, learnerId, threadId),
  };
}
