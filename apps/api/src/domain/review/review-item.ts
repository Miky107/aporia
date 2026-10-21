import type { Certainty, RetentionOutcome } from "../retention/grading.js";
import { type FsrsCard, type FsrsGrade, initialCard, schedule } from "../retention/fsrs.js";

const DAY_MS = 86_400_000;

/** A figure the person pinned, scheduled for retrieval. Created synchronously on pin; the prompt is prepared later. */
export interface ReviewItem {
  readonly id: string;
  readonly ownerId: string;
  readonly threadId: string;
  readonly momentId: string;
  /** Concept label from the concept reader, or "moment:<momentId>" when none is known. */
  readonly conceptLabel: string;
  /** The figure title. Shown in place of the prompt until one is prepared. */
  readonly title: string;
  /** Retrieval prompt written by the review.prepare job. Null until it is prepared. */
  readonly prompt: string | null;
  readonly card: FsrsCard;
  readonly dueAt: Date;
  readonly createdAt: Date;
}

/** One answer the person gave to a review prompt. Stored for the thread; never shown with a grade. */
export interface ReviewAnswer {
  readonly id: string;
  readonly itemId: string;
  readonly text: string;
  readonly outcome: RetentionOutcome;
  readonly certainty: Certainty;
  readonly answeredAt: Date;
}

export interface NewReviewItem {
  readonly id: string;
  readonly ownerId: string;
  readonly threadId: string;
  readonly momentId: string;
  readonly conceptLabel: string;
  readonly title: string;
  readonly now: Date;
}

/**
 * A new item is due one day after creation, so the first retrieval happens in a later session, not the one that
 * pinned the figure.
 */
export function createReviewItem(input: NewReviewItem): ReviewItem {
  return {
    id: input.id,
    ownerId: input.ownerId,
    threadId: input.threadId,
    momentId: input.momentId,
    conceptLabel: input.conceptLabel,
    title: input.title,
    prompt: null,
    card: initialCard(),
    dueAt: new Date(input.now.getTime() + DAY_MS),
    createdAt: input.now,
  };
}

export function isDue(item: ReviewItem, now: Date): boolean {
  return item.dueAt.getTime() <= now.getTime();
}

/** Applies one graded review to the item's schedule. The caller decides whether a grade exists at all. */
export function rescheduled(item: ReviewItem, grade: FsrsGrade, now: Date): ReviewItem {
  const result = schedule(item.card, grade, now);
  return { ...item, card: result.card, dueAt: result.dueAt };
}
