import { and, asc, desc, eq, gt, isNotNull, isNull, lte, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import type { FieldCipher } from "../../../crypto/field-cipher";
import { openText, sealText } from "../../../crypto/sealed-text";
import { moments } from "../../../schema/interaction/moments";
import {
  REVIEW_CERTAINTIES,
  REVIEW_OUTCOMES,
  reviewAnswers,
} from "../../../schema/interaction/review_answers";
import { REVIEW_CONCEPT_LABEL_MAX, reviewItems } from "../../../schema/interaction/review_items";
import { assertUuid } from "../../_shared/ids";
import {
  type Keyed,
  type KeysetPosition,
  assertPageLimit,
  keysetAfter,
  readCursor,
  takePage,
} from "../../_shared/keyset";
import { assertLangTag } from "../../_shared/lang";
import { firstOrNull, requireRow } from "../../_shared/rows";
import { type AporiaTx, withLearnerScope } from "../../_shared/scope";
import { assertUlid } from "../../_shared/ulid";
import { assertMaxLength } from "../../_shared/validation";
import { requireVisibleThread } from "../../_shared/visibility";
import type { Page, PageRequest } from "../../ports/pagination";
import type {
  NewReviewAnswer,
  NewReviewItem,
  ReviewItem,
  ReviewRepository,
  ReviewSchedule,
} from "../../ports/review-repository";

type ReviewRow = typeof reviewItems.$inferSelect;

// Upper bounds for free text. The contracts do not set these yet; they stop unbounded values from reaching the cipher.
const REVIEW_TEXT_MAX = 4000;
const CONCEPT_ID_MAX = 200;
const MAX_GRADE = 4;

async function toItem(row: ReviewRow, cipher: FieldCipher): Promise<ReviewItem> {
  return {
    id: row.id,
    threadId: row.threadId,
    momentId: row.momentId,
    conceptId: row.conceptId,
    conceptLabel: row.conceptLabel,
    prompt:
      row.promptSealed === null ? null : await openText(cipher, row.learnerId, row.promptSealed),
    lang: row.lang,
    dueAt: row.dueAt,
    fsrsState: row.fsrsState,
    lastReviewedAt: row.lastReviewedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function assertNonEmpty(value: string, max: number, field: string): void {
  if (value.length === 0) {
    throw new RangeError(`${field} must not be empty`);
  }
  assertMaxLength(value, max, field);
}

function assertOneOf(allowed: readonly string[], value: string, field: string): void {
  if (!allowed.includes(value)) {
    throw new RangeError(`${field} is not a supported value`);
  }
}

function assertNewItem(item: NewReviewItem): void {
  assertUuid(item.threadId, "threadId");
  assertUuid(item.momentId, "momentId");
  // The concept key is null while none can be resolved; when it is set it must be a real key.
  if (item.conceptId !== null) assertNonEmpty(item.conceptId, CONCEPT_ID_MAX, "conceptId");
  assertNonEmpty(item.conceptLabel, REVIEW_CONCEPT_LABEL_MAX, "conceptLabel");
}

function assertNewAnswer(answer: NewReviewAnswer): void {
  assertUlid(answer.id);
  assertUuid(answer.itemId, "itemId");
  assertMaxLength(answer.answer, REVIEW_TEXT_MAX, "answer");
  assertOneOf(REVIEW_OUTCOMES, answer.outcome, "outcome");
  assertOneOf(REVIEW_CERTAINTIES, answer.certainty, "certainty");
  if (
    answer.grade !== null &&
    (!Number.isInteger(answer.grade) || answer.grade < 1 || answer.grade > MAX_GRADE)
  ) {
    throw new RangeError(`grade must be an integer from 1 to ${String(MAX_GRADE)} or null`);
  }
}

// FK checks bypass RLS, so each write that references another row checks that the learner can see that row first.
async function requireVisibleItem(tx: AporiaTx, itemId: string): Promise<void> {
  const rows = await tx
    .select({ id: reviewItems.id })
    .from(reviewItems)
    .where(eq(reviewItems.id, itemId))
    .limit(1);
  requireRow(rows, "review item");
}

async function requireMomentInThread(
  tx: AporiaTx,
  momentId: string,
  threadId: string,
): Promise<void> {
  const rows = await tx
    .select({ id: moments.id })
    .from(moments)
    .where(and(eq(moments.id, momentId), eq(moments.threadId, threadId)))
    .limit(1);
  requireRow(rows, "moment in thread");
}

async function findByMoment(
  tx: AporiaTx,
  learnerId: string,
  momentId: string,
): Promise<ReviewRow[]> {
  return tx
    .select()
    .from(reviewItems)
    .where(and(eq(reviewItems.learnerId, learnerId), eq(reviewItems.momentId, momentId)))
    .limit(1);
}

// Idempotent on (learner, moment): the unique index is the race guard. A repeated or racing call returns the stored
// item, which may carry a different id than item.id; the caller must use the returned id.
async function createItemRow(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  item: NewReviewItem,
): Promise<ReviewItem> {
  assertNewItem(item);
  return withLearnerScope(db, learnerId, async (tx) => {
    await requireVisibleThread(tx, item.threadId);
    await requireMomentInThread(tx, item.momentId, item.threadId);
    const inserted = await tx
      .insert(reviewItems)
      .values({
        id: item.id,
        learnerId,
        threadId: item.threadId,
        momentId: item.momentId,
        conceptId: item.conceptId,
        conceptLabel: item.conceptLabel,
        dueAt: item.dueAt,
        fsrsState: item.fsrsState,
      })
      .onConflictDoNothing({ target: [reviewItems.learnerId, reviewItems.momentId] })
      .returning();
    const row =
      firstOrNull(inserted) ??
      requireRow(await findByMoment(tx, learnerId, item.momentId), "review item");
    return toItem(row, cipher);
  });
}

interface PromptUpdate {
  readonly itemId: string;
  readonly prompt: string;
  readonly lang: string;
}

// Sets the prompt once. An item that already has a prompt is returned unchanged; an item the learner cannot see fails.
async function setItemPrompt(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  update: PromptUpdate,
): Promise<ReviewItem> {
  assertUuid(update.itemId, "itemId");
  assertLangTag(update.lang);
  assertNonEmpty(update.prompt, REVIEW_TEXT_MAX, "prompt");
  const sealedPrompt = await sealText(cipher, learnerId, update.prompt);
  return withLearnerScope(db, learnerId, async (tx) => {
    const updated = await tx
      .update(reviewItems)
      .set({ promptSealed: sealedPrompt, lang: update.lang, updatedAt: sql`now()` })
      .where(
        and(
          eq(reviewItems.id, update.itemId),
          eq(reviewItems.learnerId, learnerId),
          isNull(reviewItems.promptSealed),
        ),
      )
      .returning();
    const row =
      firstOrNull(updated) ??
      requireRow(await findOwnItem(tx, learnerId, update.itemId), "review item");
    return toItem(row, cipher);
  });
}

async function findOwnItem(tx: AporiaTx, learnerId: string, itemId: string): Promise<ReviewRow[]> {
  return tx
    .select()
    .from(reviewItems)
    .where(and(eq(reviewItems.id, itemId), eq(reviewItems.learnerId, learnerId)))
    .limit(1);
}

async function readItem(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  itemId: string,
): Promise<ReviewItem | null> {
  assertUuid(itemId, "itemId");
  return withLearnerScope(db, learnerId, async (tx) => {
    const row = firstOrNull(await findOwnItem(tx, learnerId, itemId));
    return row === null ? null : toItem(row, cipher);
  });
}

// Prepared items only: an item without a prompt has nothing to review yet.
function dueWhere(learnerId: string, now: Date) {
  return and(
    eq(reviewItems.learnerId, learnerId),
    isNotNull(reviewItems.promptSealed),
    lte(reviewItems.dueAt, now),
  );
}

async function readNextDue(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  now: Date,
): Promise<ReviewItem | null> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select()
      .from(reviewItems)
      .where(dueWhere(learnerId, now))
      .orderBy(asc(reviewItems.dueAt), asc(reviewItems.id))
      .limit(1);
    const row = firstOrNull(rows);
    return row === null ? null : toItem(row, cipher);
  });
}

async function countDueItems(db: AporiaDriverDb, learnerId: string, now: Date): Promise<number> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(reviewItems)
      .where(dueWhere(learnerId, now));
    return requireRow(rows, "review count").count;
  });
}

async function readNextDueAt(
  db: AporiaDriverDb,
  learnerId: string,
  now: Date,
): Promise<Date | null> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select({ dueAt: reviewItems.dueAt })
      .from(reviewItems)
      .where(
        and(
          eq(reviewItems.learnerId, learnerId),
          isNotNull(reviewItems.promptSealed),
          gt(reviewItems.dueAt, now),
        ),
      )
      .orderBy(asc(reviewItems.dueAt), asc(reviewItems.id))
      .limit(1);
    return firstOrNull(rows)?.dueAt ?? null;
  });
}

async function readByThread(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  threadId: string,
): Promise<ReviewItem[]> {
  assertUuid(threadId, "threadId");
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select()
      .from(reviewItems)
      .where(and(eq(reviewItems.learnerId, learnerId), eq(reviewItems.threadId, threadId)))
      .orderBy(asc(reviewItems.dueAt), asc(reviewItems.id));
    return Promise.all(rows.map((row) => toItem(row, cipher)));
  });
}

// Newest first (created_at desc, id desc). The cursor carries created_at as Postgres text, so microseconds survive the
// round trip.
async function fetchItemPage(
  tx: AporiaTx,
  learnerId: string,
  position: KeysetPosition | null,
  limit: number,
): Promise<Keyed<ReviewRow>[]> {
  const learnerFilter = eq(reviewItems.learnerId, learnerId);
  const where =
    position === null
      ? learnerFilter
      : and(
          learnerFilter,
          keysetAfter(
            { at: reviewItems.createdAt, id: reviewItems.id, idKind: "uuid" },
            position,
            "desc",
          ),
        );
  return tx
    .select({ row: reviewItems, at: sql<string>`${reviewItems.createdAt}::text` })
    .from(reviewItems)
    .where(where)
    .orderBy(desc(reviewItems.createdAt), desc(reviewItems.id))
    .limit(limit + 1);
}

async function readItemPage(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  request: PageRequest,
): Promise<Page<ReviewItem>> {
  const limit = assertPageLimit(request.limit);
  const position = readCursor(request.cursor, "uuid");
  return withLearnerScope(db, learnerId, async (tx) => {
    const { kept, nextCursor } = takePage(
      await fetchItemPage(tx, learnerId, position, limit),
      limit,
    );
    const items = await Promise.all(kept.map((entry) => toItem(entry.row, cipher)));
    return { items, nextCursor };
  });
}

// Whose items, and which instant decides "due".
interface DueScope {
  readonly learnerId: string;
  readonly now: Date;
}

// Prepared items due at `scope.now`, in the same keyset order as the learner's whole list.
async function fetchDuePage(
  tx: AporiaTx,
  scope: DueScope,
  position: KeysetPosition | null,
  limit: number,
): Promise<Keyed<ReviewRow>[]> {
  const due = dueWhere(scope.learnerId, scope.now);
  const where =
    position === null
      ? due
      : and(
          due,
          keysetAfter(
            { at: reviewItems.dueAt, id: reviewItems.id, idKind: "uuid" },
            position,
            "asc",
          ),
        );
  return tx
    .select({ row: reviewItems, at: sql<string>`${reviewItems.dueAt}::text` })
    .from(reviewItems)
    .where(where)
    .orderBy(asc(reviewItems.dueAt), asc(reviewItems.id))
    .limit(limit + 1);
}

async function readDuePage(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  scope: DueScope,
  request: PageRequest,
): Promise<Page<ReviewItem>> {
  const limit = assertPageLimit(request.limit);
  const position = readCursor(request.cursor, "uuid");
  return withLearnerScope(db, scope.learnerId, async (tx) => {
    const { kept, nextCursor } = takePage(await fetchDuePage(tx, scope, position, limit), limit);
    const items = await Promise.all(kept.map((entry) => toItem(entry.row, cipher)));
    return { items, nextCursor };
  });
}

async function updateItemSchedule(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  update: { readonly itemId: string; readonly schedule: ReviewSchedule },
): Promise<ReviewItem> {
  assertUuid(update.itemId, "itemId");
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .update(reviewItems)
      .set({
        fsrsState: update.schedule.fsrsState,
        dueAt: update.schedule.dueAt,
        lastReviewedAt: update.schedule.lastReviewedAt,
        updatedAt: sql`now()`,
      })
      .where(and(eq(reviewItems.id, update.itemId), eq(reviewItems.learnerId, learnerId)))
      .returning();
    return toItem(requireRow(rows, "review item"), cipher);
  });
}

// Returns true when the answer was stored, false when an answer with the same id already exists (a retry).
async function appendReviewAnswer(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  answer: NewReviewAnswer,
): Promise<boolean> {
  assertNewAnswer(answer);
  const sealedAnswer = await sealText(cipher, learnerId, answer.answer);
  return withLearnerScope(db, learnerId, async (tx) => {
    await requireVisibleItem(tx, answer.itemId);
    const rows = await tx
      .insert(reviewAnswers)
      .values({
        id: answer.id,
        learnerId,
        itemId: answer.itemId,
        answerSealed: sealedAnswer,
        outcome: answer.outcome,
        certainty: answer.certainty,
        grade: answer.grade,
        answeredAt: answer.answeredAt,
      })
      .onConflictDoNothing({ target: reviewAnswers.id })
      .returning({ id: reviewAnswers.id });
    return rows.length > 0;
  });
}

async function readLastAnsweredAt(db: AporiaDriverDb, learnerId: string): Promise<Date | null> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select({ at: reviewAnswers.answeredAt })
      .from(reviewAnswers)
      .where(eq(reviewAnswers.learnerId, learnerId))
      .orderBy(desc(reviewAnswers.answeredAt))
      .limit(1);
    return firstOrNull(rows)?.at ?? null;
  });
}

export function createDrizzleReviewRepository(
  db: AporiaDriverDb,
  cipher: FieldCipher,
): ReviewRepository {
  return {
    createItem: (learnerId, item) => createItemRow(db, cipher, learnerId, item),
    setPrompt: (learnerId, itemId, prompt, lang) =>
      setItemPrompt(db, cipher, learnerId, { itemId, prompt, lang }),
    getItem: (learnerId, itemId) => readItem(db, cipher, learnerId, itemId),
    nextDue: (learnerId, now) => readNextDue(db, cipher, learnerId, now),
    countDue: (learnerId, now) => countDueItems(db, learnerId, now),
    nextDueAt: (learnerId, now) => readNextDueAt(db, learnerId, now),
    listByThread: (learnerId, threadId) => readByThread(db, cipher, learnerId, threadId),
    listPage: (learnerId, request) => readItemPage(db, cipher, learnerId, request),
    listDuePage: (learnerId, now, request) => readDuePage(db, cipher, { learnerId, now }, request),
    updateSchedule: (learnerId, itemId, schedule) =>
      updateItemSchedule(db, cipher, learnerId, { itemId, schedule }),
    appendAnswer: (learnerId, answer) => appendReviewAnswer(db, cipher, learnerId, answer),
    lastAnsweredAt: (learnerId) => readLastAnsweredAt(db, learnerId),
  };
}
