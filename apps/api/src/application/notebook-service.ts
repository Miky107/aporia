import type { Notebook } from "@aporia/core/generated";
import { pageOldestFirst, pageRequestOf, type PageRequest } from "../domain/cursor.js";
import type { NotebookEntry, ProjectionState } from "../domain/notebook/entry.js";
import { lineOf, sectionsOf } from "../domain/notebook/notebook.js";
import type { MomentRef } from "../domain/moment/moment.js";
import { isDue, type ReviewItem } from "../domain/review/review-item.js";
import type { LearnerEventLog } from "../ports/learner-events.js";
import type { NotebookStore, ThreadSummary } from "../ports/notebook.js";
import type { MomentReader } from "../ports/repositories.js";
import type { ReviewStore } from "../ports/review.js";
import type { Clock } from "../ports/runtime.js";
import { catchUpProjection } from "./notebook-catch-up.js";
import type { ThreadService } from "./thread-service.js";

export const NOTEBOOK_PAGE_DEFAULT = 50;
export const NOTEBOOK_PAGE_MAX = 200;

export interface PageOptions {
  readonly limit?: number | undefined;
  readonly cursor?: string | null | undefined;
}

/** A review item across threads: its prompt once one is prepared, the figure title until then. */
export interface ReviewLine {
  readonly itemId: string;
  readonly threadId: string;
  readonly momentId: string;
  readonly conceptLabel: string;
  readonly text: string;
  readonly dueAt: Date;
}

export interface ReviewPage {
  readonly items: readonly ReviewLine[];
  readonly nextCursor: string | null;
}

export interface NotebookService {
  /** One thread's notebook. Explanations are paged; the other sections are bounded by the thread. */
  forThread(ownerId: string, threadId: string, options?: PageOptions): Promise<Notebook>;
  /** Review items of every thread of the owner, newest first. */
  crossThreadReview(ownerId: string, options?: PageOptions): Promise<ReviewPage>;
}

export interface NotebookServiceDeps {
  readonly threads: ThreadService;
  readonly store: NotebookStore;
  readonly events: LearnerEventLog;
  readonly moments: MomentReader;
  readonly reviews: ReviewStore;
  readonly clock: Clock;
}

function requestOf(options: PageOptions): PageRequest {
  return pageRequestOf(options, NOTEBOOK_PAGE_DEFAULT, NOTEBOOK_PAGE_MAX);
}

function figuresOf(moments: readonly MomentRef[]): Map<string, MomentRef> {
  return new Map(moments.map((moment): [string, MomentRef] => [moment.id, moment]));
}

/** One line per figure: when a figure was pinned more than once, its latest open pin is the one shown. */
function latestPinPerFigure(pins: readonly NotebookEntry[]): NotebookEntry[] {
  const latest = new Map<string, NotebookEntry>();
  for (const pin of pins) {
    if (pin.momentId !== null) latest.set(pin.momentId, pin);
  }
  return pins.filter((pin) => pin.momentId === null || latest.get(pin.momentId) === pin);
}

/** Pinned figures. A pin keeps the name the person gave it; without one, the figure title stands in. */
function discoveredLines(
  entries: readonly NotebookEntry[],
  figures: ReadonlyMap<string, MomentRef>,
): Notebook["discovered"] {
  return latestPinPerFigure(sectionsOf(entries).discovered).map((pin) => {
    const figure = pin.momentId === null ? undefined : figures.get(pin.momentId);
    const text = pin.text.length > 0 ? pin.text : (figure?.title ?? "");
    return { ...lineOf(pin, text), figNumber: figure?.figNumber ?? null };
  });
}

/** Questions in thread order; `closed` marks the ones a later prediction or justification has worked through. */
function pendingLines(entries: readonly NotebookEntry[]): Notebook["pending"] {
  return sectionsOf(entries).pending.map((question) => ({
    ...lineOf(question, question.text),
    closed: question.closedBy !== null,
  }));
}

/** One keyset page of the person's own explanations, oldest first. The literal words are never rewritten. */
function explanationPage(
  entries: readonly NotebookEntry[],
  request: PageRequest,
): { items: Notebook["explanations"]; nextCursor: string | null } {
  const page = pageOldestFirst(
    sectionsOf(entries).explanations.map((entry) => ({
      createdAt: entry.createdAt,
      id: entry.sourceEventId,
      entry,
    })),
    request,
  );
  return {
    items: page.items.map(({ entry }) => ({
      createdAt: entry.createdAt.toISOString(),
      eventId: entry.sourceEventId,
      id: entry.sourceEventId,
      momentId: entry.momentId,
      text: entry.text,
    })),
    nextCursor: page.nextCursor,
  };
}

function summaryView(summary: ThreadSummary | null): Notebook["summary"] {
  if (summary === null) return null;
  return { lang: summary.lang, text: summary.text, updatedAt: summary.updatedAt.toISOString() };
}

/**
 * Items of the thread that are due or not yet prepared, soonest first. An unprepared item shows its figure title in
 * place of the prompt.
 */
function reviewLines(
  items: readonly ReviewItem[],
  figures: ReadonlyMap<string, MomentRef>,
  now: Date,
): Notebook["toReview"] {
  return items
    .filter((item) => item.prompt === null || isDue(item, now))
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
    .map((item) => ({
      conceptLabel: item.conceptLabel,
      dueAt: item.dueAt.toISOString(),
      figNumber: figures.get(item.momentId)?.figNumber ?? null,
      itemId: item.id,
      momentId: item.momentId,
      text: item.prompt ?? item.title,
    }));
}

/** Folds the whole backlog into the projection: catch-up reads one bounded batch per call, so repeat until the cursor stops moving. */
async function caughtUp(deps: NotebookServiceDeps, ownerId: string): Promise<ProjectionState> {
  let state = await catchUpProjection(deps.store, deps.events, ownerId);
  let next = await catchUpProjection(deps.store, deps.events, ownerId);
  while (next.cursor !== state.cursor) {
    state = next;
    next = await catchUpProjection(deps.store, deps.events, ownerId);
  }
  return state;
}

async function notebookFor(
  deps: NotebookServiceDeps,
  ownerId: string,
  threadId: string,
  request: PageRequest,
): Promise<Notebook> {
  const state = await caughtUp(deps, ownerId);
  const entries = state.entries.filter((entry) => entry.threadId === threadId);
  const [moments, items, summary] = await Promise.all([
    deps.moments.listByThread(ownerId, threadId),
    deps.reviews.listByThread(ownerId, threadId),
    deps.store.loadSummary(ownerId, threadId),
  ]);
  const figures = figuresOf(moments);
  const explanations = explanationPage(entries, request);
  return {
    discovered: discoveredLines(entries, figures),
    explanations: explanations.items,
    nextCursor: explanations.nextCursor,
    pending: pendingLines(entries),
    summary: summaryView(summary),
    threadId,
    toReview: reviewLines(items, figures, deps.clock.now()),
  };
}

/** The owner's prepared items due at `now`, earliest due first: what the notebook asks the person to review. */
async function crossThread(
  reviews: ReviewStore,
  ownerId: string,
  request: PageRequest,
  now: Date,
): Promise<ReviewPage> {
  const page = await reviews.listDuePage(ownerId, now, request);
  return {
    items: page.items.map((item) => ({
      itemId: item.id,
      threadId: item.threadId,
      momentId: item.momentId,
      conceptLabel: item.conceptLabel,
      text: item.prompt ?? item.title,
      dueAt: item.dueAt,
    })),
    nextCursor: page.nextCursor,
  };
}

export function createNotebookService(deps: NotebookServiceDeps): NotebookService {
  return {
    forThread: async (ownerId, threadId, options = {}) => {
      const request = requestOf(options);
      await deps.threads.require(ownerId, threadId);
      return notebookFor(deps, ownerId, threadId, request);
    },
    crossThreadReview: async (ownerId, options = {}) =>
      crossThread(deps.reviews, ownerId, requestOf(options), deps.clock.now()),
  };
}
