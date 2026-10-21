import {
  pageNewestFirst,
  pageOldestFirst,
  type Page,
  type PageRequest,
} from "../../domain/cursor.js";
import { isDue, type ReviewItem } from "../../domain/review/review-item.js";
import type { ReviewStore } from "../../ports/review.js";
import { appendTo, attempt, type MemoryTables } from "./tables.js";

/** Due items earliest first, keyed by (dueAt, id). pageOldestFirst orders by its createdAt field, so dueAt stands in for it. */
function pageDueFirst(items: readonly ReviewItem[], request: PageRequest): Page<ReviewItem> {
  const keyed = items.map((item) => ({ item, createdAt: item.dueAt, id: item.id }));
  const page = pageOldestFirst(keyed, request);
  return { items: page.items.map((entry) => entry.item), nextCursor: page.nextCursor };
}

/** Items are kept by id; every read filters by owner, so a foreign id behaves as a missing one. */
export function createMemoryReviewStore(tables: MemoryTables): ReviewStore {
  const itemsOf = (ownerId: string): ReviewItem[] =>
    [...tables.reviewItems.values()].filter((item) => item.ownerId === ownerId);
  const preparedOf = (ownerId: string): ReviewItem[] =>
    itemsOf(ownerId).filter((item) => item.prompt !== null);
  const owned = (ownerId: string, itemId: string): ReviewItem | undefined => {
    const item = tables.reviewItems.get(itemId);
    return item?.ownerId === ownerId ? item : undefined;
  };
  return {
    // One item per (owner, moment): a second create for the same moment returns the stored item unchanged.
    createItem: (item) => {
      const existing = itemsOf(item.ownerId).find((stored) => stored.momentId === item.momentId);
      if (existing !== undefined) return Promise.resolve(existing);
      tables.reviewItems.set(item.id, item);
      return Promise.resolve(item);
    },
    // A missing or foreign item is left alone; the service checks ownership before it writes.
    setPrompt: (ownerId, itemId, prompt) => {
      const item = owned(ownerId, itemId);
      if (item !== undefined) tables.reviewItems.set(item.id, { ...item, prompt });
      return Promise.resolve();
    },
    getItem: (ownerId, itemId) => Promise.resolve(owned(ownerId, itemId) ?? null),
    findByMoment: (ownerId, threadId, momentId) =>
      Promise.resolve(
        itemsOf(ownerId).find((item) => item.threadId === threadId && item.momentId === momentId) ??
          null,
      ),
    nextDue: (ownerId, now) =>
      Promise.resolve(earliest(preparedOf(ownerId).filter((item) => isDue(item, now)))),
    countDue: (ownerId, now) =>
      Promise.resolve(preparedOf(ownerId).filter((item) => isDue(item, now)).length),
    nextDueAt: (ownerId, now) =>
      Promise.resolve(
        earliest(preparedOf(ownerId).filter((item) => !isDue(item, now)))?.dueAt ?? null,
      ),
    listByThread: (ownerId, threadId) =>
      Promise.resolve(itemsOf(ownerId).filter((item) => item.threadId === threadId)),
    listPage: (ownerId, request) => attempt(() => pageNewestFirst(itemsOf(ownerId), request)),
    listDuePage: (ownerId, now, request) =>
      attempt(() =>
        pageDueFirst(
          preparedOf(ownerId).filter((item) => isDue(item, now)),
          request,
        ),
      ),
    updateSchedule: (ownerId, item) => {
      const current = owned(ownerId, item.id);
      if (current !== undefined)
        tables.reviewItems.set(current.id, { ...current, card: item.card, dueAt: item.dueAt });
      return Promise.resolve();
    },
    appendAnswer: (ownerId, answer) => {
      if (owned(ownerId, answer.itemId) !== undefined)
        appendTo(tables.reviewAnswers, answer.itemId, answer);
      return Promise.resolve();
    },
    lastAnsweredAt: (ownerId) => Promise.resolve(lastAnswerOf(tables, itemsOf(ownerId))),
  };
}

/** When any of the items was last answered, or null. */
function lastAnswerOf(tables: MemoryTables, items: readonly ReviewItem[]): Date | null {
  const times = items.flatMap((item) =>
    (tables.reviewAnswers.get(item.id) ?? []).map((answer) => answer.answeredAt.getTime()),
  );
  return times.length === 0 ? null : new Date(Math.max(...times));
}

/** The item with the earliest due time, or null when there are none. */
function earliest(items: readonly ReviewItem[]): ReviewItem | null {
  const sorted = [...items].sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
  return sorted[0] ?? null;
}
