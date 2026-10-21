import { DomainError, invalid, notFound } from "../domain/errors.js";
import type { ConceptReader } from "../ports/concepts.js";
import type { JobQueue } from "../ports/jobs.js";
import type { NotebookModel } from "../ports/notebook-model.js";
import type { MomentReader, ThreadRepository } from "../ports/repositories.js";
import type { ReviewStore } from "../ports/review.js";
import type { Clock, IdGenerator } from "../ports/runtime.js";
import { gradeFor } from "../domain/retention/grading.js";
import { createReviewItem, rescheduled, type ReviewItem } from "../domain/review/review-item.js";
import { replyModeFor, type ReplyMode } from "../domain/review/reply-mode.js";
import { DEFAULT_THREAD_LANG, enqueueReviewDue, enqueueReviewPrepare } from "./notebook-jobs.js";

/** A prepared item that is due: what the person is asked next. */
export interface ReviewPrompt {
  readonly itemId: string;
  readonly momentId: string;
  readonly conceptLabel: string;
  readonly text: string;
  readonly dueAt: Date;
}

/** The reply to one answer. The grade, the outcome and the schedule never leave the server; `nextDueAt` is the date. */
export interface ReviewReply {
  readonly itemId: string;
  readonly reply: string;
  readonly mode: ReplyMode;
  readonly nextDueAt: Date;
}

export interface ReviewSummary {
  readonly dueCount: number;
  readonly nextDueAt: Date | null;
}

export interface ReviewService {
  /** The prepared item that is due first, or null when nothing is due. */
  next(ownerId: string, now: Date): Promise<ReviewPrompt | null>;
  answer(ownerId: string, itemId: string, answer: string, now: Date): Promise<ReviewReply>;
  summary(ownerId: string, now: Date): Promise<ReviewSummary>;
  /** Creates the item for a pinned figure. Idempotent per moment. The prompt is prepared by a job. */
  createForPin(ownerId: string, threadId: string, momentId: string): Promise<ReviewItem>;
}

export interface ReviewServiceDeps {
  readonly reviews: ReviewStore;
  readonly threads: ThreadRepository;
  readonly moments: MomentReader;
  readonly concepts: ConceptReader;
  readonly model: NotebookModel;
  readonly jobs: JobQueue;
  readonly ids: IdGenerator;
  readonly clock: Clock;
}

function promptOf(item: ReviewItem): ReviewPrompt {
  return {
    itemId: item.id,
    momentId: item.momentId,
    conceptLabel: item.conceptLabel,
    text: item.prompt ?? item.title,
    dueAt: item.dueAt,
  };
}

async function requireItem(
  deps: ReviewServiceDeps,
  ownerId: string,
  itemId: string,
): Promise<ReviewItem> {
  const item = await deps.reviews.getItem(ownerId, itemId);
  if (item === null) throw notFound("review item");
  return item;
}

async function langOf(deps: ReviewServiceDeps, ownerId: string, threadId: string): Promise<string> {
  return (await deps.threads.findById(ownerId, threadId))?.lang ?? DEFAULT_THREAD_LANG;
}

/**
 * Reads the answer, grades it, reschedules the item, stores the answer, and replies. Model calls come first, so a
 * failed call stores nothing. An unclear answer has no grade: the schedule stays and the reply asks one question.
 */
async function answerItem(
  deps: ReviewServiceDeps,
  ownerId: string,
  itemId: string,
  input: { readonly text: string; readonly now: Date },
): Promise<ReviewReply> {
  const { text, now } = input;
  if (text.trim().length === 0) throw invalid("answer must not be empty");
  const item = await requireItem(deps, ownerId, itemId);
  if (item.prompt === null) throw new DomainError("conflict", "review item has no prompt yet");
  const lang = await langOf(deps, ownerId, item.threadId);
  const interpretation = await deps.model.interpretAnswer({
    question: item.prompt,
    answer: text,
    lang,
  });
  const { outcome, certainty } = interpretation;
  const grade = gradeFor(outcome, certainty);
  const updated = grade === null ? item : rescheduled(item, grade, now);
  const mode = replyModeFor(outcome);
  const reply = await deps.model.replyTo({
    question: item.prompt,
    answer: text,
    lang,
    mode,
    clarificationHint: interpretation.clarificationHint,
  });
  if (grade !== null) await deps.reviews.updateSchedule(ownerId, updated);
  await deps.reviews.appendAnswer(ownerId, {
    id: deps.ids.next(),
    itemId,
    text,
    outcome,
    certainty,
    answeredAt: now,
  });
  return { itemId, reply: reply.reply, mode, nextDueAt: updated.dueAt };
}

async function createItemForPin(
  deps: ReviewServiceDeps,
  ownerId: string,
  threadId: string,
  momentId: string,
): Promise<ReviewItem> {
  const existing = await deps.reviews.findByMoment(ownerId, threadId, momentId);
  if (existing !== null) return existing;
  const moment = await deps.moments.findById(ownerId, momentId);
  if (moment === undefined || moment.threadId !== threadId) throw notFound("moment");
  const conceptLabel =
    (await deps.concepts.conceptForMoment(ownerId, momentId)) ?? `moment:${momentId}`;
  const first =
    (await deps.reviews.listPage(ownerId, { limit: 1, cursor: null })).items.length === 0;
  const item = createReviewItem({
    id: deps.ids.next(),
    ownerId,
    threadId,
    momentId,
    conceptLabel,
    title: moment.title,
    now: deps.clock.now(),
  });
  const stored = await deps.reviews.createItem(item);
  // A concurrent pin of the same moment stored its item first: that one is the item, and its jobs are already queued.
  if (stored.id !== item.id) return stored;
  await enqueueReviewPrepare(deps.jobs, ownerId, stored.id);
  if (first) await enqueueReviewDue(deps.jobs, ownerId, stored.createdAt);
  return stored;
}

export function createReviewService(deps: ReviewServiceDeps): ReviewService {
  return {
    next: async (ownerId, now) => {
      const item = await deps.reviews.nextDue(ownerId, now);
      return item === null ? null : promptOf(item);
    },
    answer: (ownerId, itemId, answer, now) =>
      answerItem(deps, ownerId, itemId, { text: answer, now }),
    summary: async (ownerId, now) => ({
      dueCount: await deps.reviews.countDue(ownerId, now),
      nextDueAt: await deps.reviews.nextDueAt(ownerId, now),
    }),
    createForPin: (ownerId, threadId, momentId) =>
      createItemForPin(deps, ownerId, threadId, momentId),
  };
}
