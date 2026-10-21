import type { Page, PageRequest } from "./pagination";

export type ReviewOutcome = "none" | "partial" | "full" | "unclear";
export type ReviewCertainty = "low" | "medium" | "high";

// fsrsState is server-only scheduling state. Clients never receive it; the API layer decides what to expose.
export interface ReviewItem {
  readonly id: string;
  readonly threadId: string;
  readonly momentId: string;
  // Canonical concept key, or null while none can be resolved for the moment. Not a label: see conceptLabel.
  readonly conceptId: string | null;
  readonly conceptLabel: string;
  // Decrypted prompt; null until setPrompt() prepares the item.
  readonly prompt: string | null;
  readonly lang: string | null;
  readonly dueAt: Date;
  readonly fsrsState: Record<string, unknown>;
  readonly lastReviewedAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface NewReviewItem {
  // Uuid chosen by the caller so its id matches the one the api holds. Omitted: the db generates one.
  readonly id?: string;
  readonly threadId: string;
  readonly momentId: string;
  // Canonical concept key, or null while none can be resolved. Never a label.
  readonly conceptId: string | null;
  readonly conceptLabel: string;
  readonly dueAt: Date;
  readonly fsrsState: Record<string, unknown>;
}

export interface ReviewSchedule {
  readonly fsrsState: Record<string, unknown>;
  readonly dueAt: Date;
  readonly lastReviewedAt: Date;
}

export interface NewReviewAnswer {
  readonly id: string;
  readonly itemId: string;
  // Free text, sealed at rest.
  readonly answer: string;
  readonly outcome: ReviewOutcome;
  readonly certainty: ReviewCertainty;
  // Internal grade (1 to 4), never returned to clients. Null when the answer was not graded.
  readonly grade: number | null;
  readonly answeredAt: Date;
}

export interface ReviewRepository {
  // Idempotent on (learner, moment): one item per moment, enforced by a unique index. A repeated or racing call returns
  // the stored item unchanged. That item may have a different id than item.id, so callers must use the returned id.
  createItem(learnerId: string, item: NewReviewItem): Promise<ReviewItem>;
  // Sets the prompt and its lang once. A second call returns the existing item unchanged. Fails when the item is not
  // visible to the learner.
  setPrompt(learnerId: string, itemId: string, prompt: string, lang: string): Promise<ReviewItem>;
  getItem(learnerId: string, itemId: string): Promise<ReviewItem | null>;
  // Earliest item with a prompt and due_at <= now (due_at asc, id asc), or null.
  nextDue(learnerId: string, now: Date): Promise<ReviewItem | null>;
  // Number of prepared items with due_at <= now.
  countDue(learnerId: string, now: Date): Promise<number>;
  // Earliest due_at strictly after now among prepared items, or null.
  nextDueAt(learnerId: string, now: Date): Promise<Date | null>;
  listByThread(learnerId: string, threadId: string): Promise<ReviewItem[]>;
  // All of the learner's items across threads, newest first (created_at desc, id desc).
  listPage(learnerId: string, request: PageRequest): Promise<Page<ReviewItem>>;
  // Prepared items with due_at <= now, earliest due first (due_at asc, id asc).
  listDuePage(learnerId: string, now: Date, request: PageRequest): Promise<Page<ReviewItem>>;
  updateSchedule(learnerId: string, itemId: string, schedule: ReviewSchedule): Promise<ReviewItem>;
  // Returns true when the answer was stored, false when an answer with the same id already exists (a retry).
  appendAnswer(learnerId: string, answer: NewReviewAnswer): Promise<boolean>;
  // Latest answered_at of any of the learner's answers, or null.
  lastAnsweredAt(learnerId: string): Promise<Date | null>;
}
