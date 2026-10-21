import type { Repositories, ReviewItem as DbReviewItem } from "@aporia/db";
import type { Page, PageRequest } from "../../domain/cursor.js";
import { initialCard, type CardState, type FsrsCard } from "../../domain/retention/fsrs.js";
import { gradeFor } from "../../domain/retention/grading.js";
import type { ReviewItem } from "../../domain/review/review-item.js";
import { DEFAULT_LANG } from "../../domain/thread/thread.js";
import type { ReviewStore } from "../../ports/review.js";
import type { Clock } from "../../ports/runtime.js";
import type { MomentIdMap } from "./moment-id-map.js";
import { dbIdOf, publicIdOf } from "./moment-mapping.js";

export interface DbReviewStoreDeps {
  readonly repos: Repositories;
  readonly ids: MomentIdMap;
  readonly clock: Clock;
}

const CARD_STATES: readonly CardState[] = ["new", "learning", "review", "relearning"];

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/** Scheduling state as stored: the card with its last review time as an ISO string. */
export function stateOf(card: FsrsCard): Record<string, unknown> {
  return { ...card, lastReviewAt: card.lastReviewAt?.toISOString() ?? null };
}

/** Card from its stored state. A missing or unreadable field reads as the first-review value. */
export function cardOf(state: Record<string, unknown>): FsrsCard {
  const fresh = initialCard();
  const last =
    typeof state.lastReviewAt === "string" && !Number.isNaN(Date.parse(state.lastReviewAt))
      ? new Date(state.lastReviewAt)
      : null;
  return {
    stability: numberOr(state.stability, fresh.stability),
    difficulty: numberOr(state.difficulty, fresh.difficulty),
    state: CARD_STATES.find((name) => name === state.state) ?? fresh.state,
    reps: numberOr(state.reps, fresh.reps),
    lapses: numberOr(state.lapses, fresh.lapses),
    lastReviewAt: last,
  };
}

/** Items store no title of their own: the figure title is the moment's, read in one query for all the rows. */
async function titlesOf(
  repos: Repositories,
  ownerId: string,
  rows: readonly DbReviewItem[],
): Promise<Map<string, string>> {
  const momentIds = [...new Set(rows.map((row) => row.momentId))];
  const found = await repos.moments.listTitles(ownerId, momentIds);
  return new Map(found.map((moment) => [moment.id, moment.title]));
}

function toDomain(row: DbReviewItem, ownerId: string, ids: MomentIdMap, title: string): ReviewItem {
  return {
    id: row.id,
    ownerId,
    threadId: row.threadId,
    momentId: publicIdOf(ids, row.momentId),
    conceptLabel: row.conceptLabel,
    title,
    prompt: row.prompt,
    card: cardOf(row.fsrsState),
    dueAt: row.dueAt,
    createdAt: row.createdAt,
  };
}

async function mapRows(
  deps: DbReviewStoreDeps,
  ownerId: string,
  rows: readonly DbReviewItem[],
): Promise<ReviewItem[]> {
  const titles = await titlesOf(deps.repos, ownerId, rows);
  return rows.map((row) =>
    toDomain(row, ownerId, deps.ids, titles.get(row.momentId) ?? row.conceptLabel),
  );
}

async function mapOne(
  deps: DbReviewStoreDeps,
  ownerId: string,
  row: DbReviewItem | null,
): Promise<ReviewItem | null> {
  if (row === null) return null;
  const [item] = await mapRows(deps, ownerId, [row]);
  return item ?? null;
}

/** Prompts carry the language of their thread, which the db requires with every prompt. */
async function langOf(repos: Repositories, ownerId: string, threadId: string): Promise<string> {
  const thread = await repos.threads.findById(ownerId, threadId);
  return thread?.lang ?? DEFAULT_LANG;
}

function writeMethods(
  deps: DbReviewStoreDeps,
): Pick<ReviewStore, "createItem" | "setPrompt" | "updateSchedule" | "appendAnswer"> {
  const { repos, ids, clock } = deps;
  return {
    // Returns the stored item. When the moment already had one, that item wins and its id differs from item.id.
    // conceptId stays null: the review path has no moment-to-concept link, so only the label is known.
    createItem: async (item) => {
      const stored = await repos.review.createItem(item.ownerId, {
        id: item.id,
        threadId: item.threadId,
        momentId: dbIdOf(ids, item.momentId),
        conceptId: null,
        conceptLabel: item.conceptLabel,
        dueAt: item.dueAt,
        fsrsState: stateOf(item.card),
      });
      const mapped = await mapOne(deps, item.ownerId, stored);
      if (mapped === null) throw new Error("created review item is missing");
      return mapped;
    },
    // A missing or foreign item is left alone; the service checks ownership before it writes.
    setPrompt: async (ownerId, itemId, prompt) => {
      const item = await repos.review.getItem(ownerId, itemId);
      if (item === null) return;
      await repos.review.setPrompt(
        ownerId,
        itemId,
        prompt,
        await langOf(repos, ownerId, item.threadId),
      );
    },
    updateSchedule: async (ownerId, item) => {
      await repos.review.updateSchedule(ownerId, item.id, {
        fsrsState: stateOf(item.card),
        dueAt: item.dueAt,
        lastReviewedAt: item.card.lastReviewAt ?? clock.now(),
      });
    },
    appendAnswer: async (ownerId, answer) => {
      await repos.review.appendAnswer(ownerId, {
        id: answer.id,
        itemId: answer.itemId,
        answer: answer.text,
        outcome: answer.outcome,
        certainty: answer.certainty,
        grade: gradeFor(answer.outcome, answer.certainty),
        answeredAt: answer.answeredAt,
      });
    },
  };
}

function readMethods(
  deps: DbReviewStoreDeps,
): Omit<ReviewStore, "createItem" | "setPrompt" | "updateSchedule" | "appendAnswer"> {
  const { repos, ids } = deps;
  return {
    getItem: async (ownerId, itemId) =>
      mapOne(deps, ownerId, await repos.review.getItem(ownerId, itemId)),
    findByMoment: async (ownerId, threadId, momentId) => {
      const dbMomentId = dbIdOf(ids, momentId);
      const rows = await repos.review.listByThread(ownerId, threadId);
      return mapOne(deps, ownerId, rows.find((row) => row.momentId === dbMomentId) ?? null);
    },
    nextDue: async (ownerId, now) =>
      mapOne(deps, ownerId, await repos.review.nextDue(ownerId, now)),
    countDue: (ownerId, now) => repos.review.countDue(ownerId, now),
    nextDueAt: (ownerId, now) => repos.review.nextDueAt(ownerId, now),
    lastAnsweredAt: (ownerId) => repos.review.lastAnsweredAt(ownerId),
    listByThread: async (ownerId, threadId) =>
      mapRows(deps, ownerId, await repos.review.listByThread(ownerId, threadId)),
    listPage: async (ownerId, request: PageRequest): Promise<Page<ReviewItem>> => {
      const page = await repos.review.listPage(ownerId, request);
      return { items: await mapRows(deps, ownerId, page.items), nextCursor: page.nextCursor };
    },
    listDuePage: async (ownerId, now, request: PageRequest): Promise<Page<ReviewItem>> => {
      const page = await repos.review.listDuePage(ownerId, now, request);
      return { items: await mapRows(deps, ownerId, page.items), nextCursor: page.nextCursor };
    },
  };
}

/** The api review port over the db review repository. Moment ids cross as public ids and are mapped to db uuids here. */
export function createDbReviewStore(deps: DbReviewStoreDeps): ReviewStore {
  return { ...writeMethods(deps), ...readMethods(deps) };
}
