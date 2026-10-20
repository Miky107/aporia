import { asc, eq, sql } from "drizzle-orm";
import type { AporiaDb } from "../../../client";
import type { FieldCipher } from "../../../crypto/field-cipher";
import { open, seal } from "../../../crypto/envelope";
import { moments } from "../../../schema/interaction/moments";
import { threads } from "../../../schema/interaction/threads";
import { firstOrNull, requireRow } from "../../_shared/rows";
import { type AporiaTx, withLearnerScope } from "../../_shared/scope";
import { LIMITS, assertMaxLength } from "../../_shared/validation";
import { lockVisibleThread, requireSessionInThread } from "../../_shared/visibility";
import type { Moment } from "../../ports/contract-types";
import type { MomentRepository, NewMoment } from "../../ports/moment-repository";

type MomentRow = typeof moments.$inferSelect;

export async function toMoment(row: MomentRow, cipher: FieldCipher, learnerId: string): Promise<Moment> {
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

async function insertMoment(tx: AporiaTx, input: NewMoment, figNumber: number, sealedSpec: unknown): Promise<MomentRow> {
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

async function appendMoment(tx: AporiaTx, cipher: FieldCipher, learnerId: string, input: NewMoment): Promise<Moment> {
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

export function createDrizzleMomentRepository(db: AporiaDb, cipher: FieldCipher): MomentRepository {
  return {
    append: (learnerId, input) =>
      withLearnerScope(db, learnerId, (tx) => appendMoment(tx, cipher, learnerId, input)),

    findById: (learnerId, momentId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx.select().from(moments).where(eq(moments.id, momentId)).limit(1);
        const row = firstOrNull(rows);
        return row === null ? null : toMoment(row, cipher, learnerId);
      }),

    listByThread: (learnerId, threadId) =>
      withLearnerScope(db, learnerId, async (tx) => {
        const rows = await tx
          .select()
          .from(moments)
          .where(eq(moments.threadId, threadId))
          .orderBy(asc(moments.figNumber));
        return Promise.all(rows.map((row) => toMoment(row, cipher, learnerId)));
      }),
  };
}
