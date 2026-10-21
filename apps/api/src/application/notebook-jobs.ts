import { invalid } from "../domain/errors.js";
import { USER_UTTERANCE_EVENT } from "../domain/events/catalog.js";
import { isRecord } from "../domain/guards.js";
import { truncate } from "../domain/text.js";
import type { JobQueue, JobWorker } from "../ports/jobs.js";
import type { Logger } from "../ports/observability.js";
import type { LearnerEvent, LearnerEventLog } from "../ports/learner-events.js";
import type { NotebookModel } from "../ports/notebook-model.js";
import type { NotebookStore, ThreadSummary } from "../ports/notebook.js";
import type { MomentReader, ThreadRepository } from "../ports/repositories.js";
import type { ReviewStore } from "../ports/review.js";
import type { Clock } from "../ports/runtime.js";
import { catchUpProjection } from "./notebook-catch-up.js";
import { promptCharBudget } from "./prompt-budget.js";

export const SUMMARY_JOB = "notebook.summary";
export const REVIEW_PREPARE_JOB = "review.prepare";
export const REVIEW_DUE_JOB = "review.due";
export const DEFAULT_THREAD_LANG = "en";

/** Learner events read per store call. */
const READ_BATCH = 500;
/** Turns the summary reads per run; a longer backlog is summarized by the next session's run. */
const SUMMARY_EVENT_MAX = 200;
const SUMMARY_TEXT_MAX = 4000;

/** The summary's input budget in characters, from its contract. */
const SUMMARY_CHAR_BUDGET = promptCharBudget("notebook.summary");
const RETENTION_WORD_MAX = 1000;
/** Concept label the review service writes when a moment has no concept link. */
const FALLBACK_CONCEPT_PREFIX = "moment:";

export interface NotebookJobDeps {
  readonly store: NotebookStore;
  readonly events: LearnerEventLog;
  readonly threads: ThreadRepository;
  readonly moments: MomentReader;
  readonly reviews: ReviewStore;
  readonly model: NotebookModel;
  readonly jobs: JobQueue;
  readonly clock: Clock;
  readonly logger: Logger;
}

/** One enqueue per thread. A second session end while the job is open joins it, and the run reads whatever is new. */
export async function enqueueSummary(
  jobs: JobQueue,
  ownerId: string,
  threadId: string,
): Promise<void> {
  await jobs.enqueue(
    SUMMARY_JOB,
    ownerId,
    { threadId },
    { dedupeKey: `${SUMMARY_JOB}:${threadId}` },
  );
}

export async function enqueueReviewPrepare(
  jobs: JobQueue,
  ownerId: string,
  itemId: string,
): Promise<void> {
  await jobs.enqueue(
    REVIEW_PREPARE_JOB,
    ownerId,
    { itemId },
    { dedupeKey: `${REVIEW_PREPARE_JOB}:${itemId}` },
  );
}

/** The due check runs once per owner per UTC day; the key is the day the run is for. */
export async function enqueueReviewDue(
  jobs: JobQueue,
  ownerId: string,
  runAt: Date,
): Promise<void> {
  const day = runAt.toISOString().slice(0, 10);
  await jobs.enqueue(
    REVIEW_DUE_JOB,
    ownerId,
    {},
    { runAt, dedupeKey: `${REVIEW_DUE_JOB}:${ownerId}:${day}` },
  );
}

export function registerNotebookJobs(worker: JobWorker, deps: NotebookJobDeps): void {
  worker.register(SUMMARY_JOB, (job) =>
    summarizeThread(deps, job.ownerId, stringField(job.payload, "threadId")),
  );
  worker.register(REVIEW_PREPARE_JOB, (job) =>
    prepareItem(deps, job.ownerId, stringField(job.payload, "itemId")),
  );
  worker.register(REVIEW_DUE_JOB, (job) => checkDue(deps, job.ownerId));
}

export function stringField(payload: unknown, field: string): string {
  const value = isRecord(payload) ? payload[field] : undefined;
  if (typeof value !== "string" || value.length === 0) throw invalid(`job payload needs ${field}`);
  return value;
}

/** The learner's utterance in this thread, or null for any other event. */
function summaryTurnOf(
  event: LearnerEvent,
  threadId: string,
): { eventId: string; role: "learner"; text: string } | null {
  const text = event.payload["text"];
  if (
    event.type !== USER_UTTERANCE_EVENT ||
    event.threadId !== threadId ||
    typeof text !== "string"
  )
    return null;
  if (text.trim().length === 0) return null;
  return { eventId: event.id, role: "learner", text: truncate(text, SUMMARY_TEXT_MAX) };
}

interface NewTurns {
  readonly turns: { eventId: string; role: "learner"; text: string }[];
  /** Id of the last event read, from any thread: the summary never reads it again. */
  readonly through: string | null;
}

/**
 * Reads the learner's events after `afterId` until the summary has enough turns, the turns fill `charBudget`, or the
 * log ends. The cursor stops at the last event consumed, so a turn that did not fit is read by the next run.
 */
async function newThreadTurns(
  events: LearnerEventLog,
  scope: { readonly ownerId: string; readonly threadId: string },
  afterId: string | null,
  charBudget: number,
): Promise<NewTurns> {
  const { ownerId, threadId } = scope;
  const turns: NewTurns["turns"] = [];
  let through = afterId;
  let chars = 0;
  let batch = await events.listAfter(ownerId, afterId, READ_BATCH);
  while (batch.length > 0) {
    for (const event of batch) {
      const turn = summaryTurnOf(event, threadId);
      // The first turn is always taken, so one long turn can never stall the summary.
      if (turn !== null && turns.length > 0 && chars + turn.text.length > charBudget)
        return { turns, through };
      if (turn !== null) {
        turns.push(turn);
        chars += turn.text.length;
      }
      through = event.id;
      if (turns.length >= SUMMARY_EVENT_MAX) return { turns, through };
    }
    if (batch.length < READ_BATCH) break;
    batch = await events.listAfter(ownerId, through, READ_BATCH);
  }
  return { turns, through };
}

/**
 * Merges the thread's new turns into its rolling summary. Idempotent: a run that finds no new turns changes nothing,
 * and the saved cursor means a rerun never folds the same turns twice.
 */
async function summarizeThread(
  deps: NotebookJobDeps,
  ownerId: string,
  threadId: string,
): Promise<null> {
  const thread = await deps.threads.findById(ownerId, threadId);
  if (thread === undefined) return null;
  const previous: ThreadSummary | null = await deps.store.loadSummary(ownerId, threadId);
  // The previous summary is part of the same model input, so it takes its characters out of the budget.
  const { turns, through } = await newThreadTurns(
    deps.events,
    { ownerId, threadId },
    previous?.throughEventId ?? null,
    SUMMARY_CHAR_BUDGET - (previous?.text.length ?? 0),
  );
  if (turns.length === 0) return null;
  const lang = thread.lang ?? DEFAULT_THREAD_LANG;
  const output = await deps.model.summarize({
    events: turns,
    lang,
    previous: previous?.text ?? null,
  });
  // Citations are kept only when they point at a turn the model was given.
  const given = new Set(turns.map((turn) => turn.eventId));
  await deps.store.saveSummary(ownerId, threadId, {
    text: output.text,
    lang,
    updatedAt: deps.clock.now(),
    throughEventId: through,
    eventIds: output.eventIds.filter((id) => given.has(id)),
  });
  return null;
}

/**
 * The text of the learner's turn that produced a moment. Folds the log forward one batch at a time until the turn is
 * read, so a backlog longer than one batch still yields the words. Stops when a batch moves the cursor no further.
 */
export async function learnerWordsOf(
  deps: Pick<NotebookJobDeps, "store" | "events">,
  ownerId: string,
  turnId: string | undefined,
): Promise<string[]> {
  if (turnId === undefined) return [];
  const heard = async (): Promise<string | undefined> =>
    (await deps.store.utterancesById(ownerId, [turnId])).get(turnId);
  let text = await heard();
  let before: string | null | undefined;
  while (text === undefined) {
    const state = await catchUpProjection(deps.store, deps.events, ownerId);
    if (state.cursor === before) break;
    before = state.cursor;
    text = await heard();
  }
  return text === undefined ? [] : [truncate(text, RETENTION_WORD_MAX)];
}

/** Writes the retrieval prompt of one item. A prepared item is left alone, so a rerun changes nothing. */
async function prepareItem(deps: NotebookJobDeps, ownerId: string, itemId: string): Promise<null> {
  const item = await deps.reviews.getItem(ownerId, itemId);
  if (item === null || item.prompt !== null) return null;
  const figure = await deps.moments.findById(ownerId, item.momentId);
  const thread = await deps.threads.findById(ownerId, item.threadId);
  const question = await deps.model.retentionQuestion({
    conceptLabel: item.conceptLabel.startsWith(FALLBACK_CONCEPT_PREFIX) ? null : item.conceptLabel,
    lang: thread?.lang ?? DEFAULT_THREAD_LANG,
    learnerWords: await learnerWordsOf(deps, ownerId, figure?.turnId),
    moment: { figNumber: figure?.figNumber ?? null, title: item.title },
  });
  await deps.reviews.setPrompt(ownerId, item.id, question.question);
  return null;
}

/**
 * Counts the owner's due items and schedules the next day's check while the owner still has items. The count is
 * logged; it never leaves the server with a grade or score.
 */
async function checkDue(deps: NotebookJobDeps, ownerId: string): Promise<null> {
  const now = deps.clock.now();
  const dueCount = await deps.reviews.countDue(ownerId, now);
  deps.logger.info({ ownerId, dueCount }, REVIEW_DUE_JOB);
  const remaining = await deps.reviews.listPage(ownerId, { limit: 1, cursor: null });
  if (remaining.items.length > 0) {
    await enqueueReviewDue(deps.jobs, ownerId, nextUtcMidnight(now));
  }
  return null;
}

export function nextUtcMidnight(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}
