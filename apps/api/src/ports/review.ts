import type { Page, PageRequest } from "../domain/cursor.js";
import type { ReviewAnswer, ReviewItem } from "../domain/review/review-item.js";

/**
 * Review items and their answers, scoped to the owner. "Prepared" means the item has a prompt; only prepared items
 * are offered for practice, counted as due, or reported as upcoming.
 */
export interface ReviewStore {
  /**
   * Stores the item unless the owner already has one for the same moment (one item per moment). Returns the stored
   * item, which carries a different id than `item` when the moment was already taken, so callers use the returned id.
   */
  createItem(item: ReviewItem): Promise<ReviewItem>;
  setPrompt(ownerId: string, itemId: string, prompt: string): Promise<void>;
  getItem(ownerId: string, itemId: string): Promise<ReviewItem | null>;
  findByMoment(ownerId: string, threadId: string, momentId: string): Promise<ReviewItem | null>;
  /** The prepared item with the earliest due time at or before `now`, or null. */
  nextDue(ownerId: string, now: Date): Promise<ReviewItem | null>;
  /** How many prepared items are due at `now`. */
  countDue(ownerId: string, now: Date): Promise<number>;
  /** The earliest due time of a prepared item after `now`, or null. */
  nextDueAt(ownerId: string, now: Date): Promise<Date | null>;
  /** Every item of one thread, prepared or not. */
  listByThread(ownerId: string, threadId: string): Promise<readonly ReviewItem[]>;
  /** Every item of the owner, newest first. */
  listPage(ownerId: string, request: PageRequest): Promise<Page<ReviewItem>>;
  /** The prepared items due at `now`, earliest due first. */
  listDuePage(ownerId: string, now: Date, request: PageRequest): Promise<Page<ReviewItem>>;
  updateSchedule(ownerId: string, item: ReviewItem): Promise<void>;
  appendAnswer(ownerId: string, answer: ReviewAnswer): Promise<void>;
  /** When the owner last answered any recall prompt, or null; the review page interleaves challenges by it. */
  lastAnsweredAt(ownerId: string): Promise<Date | null>;
}
