import { describe, expect, it } from "vitest";
import type { MomentRef } from "../domain/moment/moment.js";
import { createReviewItem } from "../domain/review/review-item.js";
import type {
  EnqueueOptions,
  Job,
  JobContext,
  JobHandler,
  JobQueue,
  JobWorker,
} from "../ports/jobs.js";
import type { LearnerEvent, LearnerEventLog } from "../ports/learner-events.js";
import type { NotebookModel } from "../ports/notebook-model.js";
import type { MomentReader } from "../ports/repositories.js";
import { createFakeNotebookModel } from "../infrastructure/memory/fake-notebook-model.js";
import { createMemoryNotebookStore } from "../infrastructure/memory/notebook-store.js";
import { createThreadRepository } from "../infrastructure/memory/repositories.js";
import { createMemoryReviewStore } from "../infrastructure/memory/review-store.js";
import { createMemoryTables } from "../infrastructure/memory/tables.js";
import { createThreadProfiles } from "../infrastructure/shared/thread-profiles.js";
import {
  enqueueReviewDue,
  enqueueSummary,
  REVIEW_DUE_JOB,
  REVIEW_PREPARE_JOB,
  registerNotebookJobs,
  SUMMARY_JOB,
} from "./notebook-jobs.js";

const OWNER = "learner-1";
const NOW = new Date("2026-10-20T15:00:00Z");
const silent = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

interface Enqueued {
  readonly kind: string;
  readonly options: EnqueueOptions | undefined;
}

function recordingQueue(): { jobs: JobQueue; enqueued: Enqueued[] } {
  const enqueued: Enqueued[] = [];
  const jobs: JobQueue = {
    enqueue: <P>(
      kind: string,
      ownerId: string,
      payload: P,
      options?: EnqueueOptions,
    ): Promise<Job<P>> => {
      enqueued.push({ kind, options });
      const job: Job<P> = {
        id: `job-${String(enqueued.length)}`,
        kind,
        ownerId,
        payload,
        attempt: 0,
        status: "queued",
        progress: null,
        resultRef: null,
      };
      return Promise.resolve(job);
    },
    get: () => Promise.resolve(null),
    cancel: () => Promise.resolve(false),
  };
  return { jobs, enqueued };
}

type AnyHandler = (job: Job, ctx: JobContext) => Promise<string | null>;

/** Captures the registered handlers so a test can run one the way the worker would. */
function capturingWorker() {
  const handlers = new Map<string, AnyHandler>();
  const worker: JobWorker = {
    register: <P>(kind: string, handler: JobHandler<P>) => {
      handlers.set(kind, (job, ctx) => handler(job as Job<P>, ctx));
    },
    start: () => undefined,
    stop: () => Promise.resolve(),
  };
  const run = (kind: string, payload: unknown): Promise<string | null> => {
    const handler = handlers.get(kind);
    if (handler === undefined) throw new Error(`no handler for ${kind}`);
    const job: Job = {
      id: "job",
      kind,
      ownerId: OWNER,
      payload,
      attempt: 1,
      status: "running",
      progress: null,
      resultRef: null,
    };
    return handler(job, {
      signal: new AbortController().signal,
      progress: () => Promise.resolve(),
    });
  };
  return { worker, run };
}

/** Event log over an array, read in array order, as the learner-wide log is read in id order. */
function eventLogOf(events: readonly LearnerEvent[]): LearnerEventLog {
  return {
    listAfter: (_ownerId, afterId, limit) => {
      const start = afterId === null ? 0 : events.findIndex((event) => event.id === afterId) + 1;
      return Promise.resolve(events.slice(start, start + limit));
    },
  };
}

function utterance(id: string, threadId: string, text: string): LearnerEvent {
  return {
    id,
    sessionId: "session-1",
    threadId,
    createdAt: NOW,
    type: "user.utterance",
    payload: { text },
  };
}

function figure(): MomentRef {
  return {
    id: "moment-1",
    threadId: "thread-1",
    sessionId: "session-1",
    turnId: "turn-a",
    title: "Figure 1",
    figNumber: 1,
    pinnedName: null,
  };
}

async function setup(
  options: {
    model?: NotebookModel;
    lang?: string | null;
    events?: (threadId: string) => LearnerEvent[];
  } = {},
) {
  const clock = { now: () => NOW };
  let next = 0;
  const ids = { next: () => `id-${String(++next)}` };
  const tables = createMemoryTables();
  const threads = createThreadRepository({ tables, clock, ids }, createThreadProfiles());
  const thread = await threads.create({
    ownerId: OWNER,
    goal: "Limits",
    lang: options.lang === undefined ? "en" : options.lang,
  });
  const events: LearnerEvent[] = options.events?.(thread.id) ?? [
    utterance("e1", thread.id, "limits are about direction"),
    utterance("e2", "thread-other", "a different thread"),
    utterance("e3", thread.id, "sequences converge"),
  ];
  const moments: MomentReader = {
    findById: () => Promise.resolve(figure()),
    listByThread: () => Promise.resolve([figure()]),
  };
  const store = createMemoryNotebookStore(tables);
  const reviews = createMemoryReviewStore(tables);
  const queue = recordingQueue();
  const capture = capturingWorker();
  registerNotebookJobs(capture.worker, {
    store,
    events: eventLogOf(events),
    threads,
    moments,
    reviews,
    model: options.model ?? createFakeNotebookModel(),
    jobs: queue.jobs,
    clock,
    logger: silent,
  });
  return {
    threadId: thread.id,
    store,
    reviews,
    queue,
    run: capture.run,
    events,
    threads,
    ids,
    clock,
  };
}

describe("thread summary job", () => {
  it("summarizes the thread's learner turns and stores the cursor past the last event read", async () => {
    const { threadId, store, run } = await setup();
    await run(SUMMARY_JOB, { threadId });
    const saved = await store.loadSummary(OWNER, threadId);
    expect(saved?.text.length).toBeGreaterThan(0);
    expect(saved?.throughEventId).toBe("e3");
    expect(saved?.eventIds).toEqual(["e1", "e3"]);
  });

  it("changes nothing and calls no model when no new turns arrived", async () => {
    const base = createFakeNotebookModel();
    let calls = 0;
    const model: NotebookModel = {
      ...base,
      summarize: (input) => {
        calls += 1;
        return base.summarize(input);
      },
    };
    const { threadId, store, run } = await setup({ model });
    await run(SUMMARY_JOB, { threadId });
    const first = await store.loadSummary(OWNER, threadId);
    await run(SUMMARY_JOB, { threadId });
    expect(calls).toBe(1);
    expect(await store.loadSummary(OWNER, threadId)).toEqual(first);
  });

  it("drops cited event ids the model was not given", async () => {
    const base = createFakeNotebookModel();
    const model: NotebookModel = {
      ...base,
      summarize: async (input) => {
        const output = await base.summarize(input);
        return { ...output, eventIds: [...output.eventIds, "ghost"] };
      },
    };
    const { threadId, store, run } = await setup({ model });
    await run(SUMMARY_JOB, { threadId });
    expect((await store.loadSummary(OWNER, threadId))?.eventIds).toEqual(["e1", "e3"]);
  });
});

describe("thread summary budget", () => {
  it("sends turns up to the character budget and leaves the rest for the next run", async () => {
    const base = createFakeNotebookModel();
    const sent: number[] = [];
    const model: NotebookModel = {
      ...base,
      summarize: (input) => {
        sent.push(input.events.length);
        return base.summarize(input);
      },
    };
    // Each turn is 3000 characters and the budget is 2500 tokens x 3 chars, so two turns fit per run.
    const long = "w".repeat(3000);
    const { threadId, store, run } = await setup({
      model,
      events: (id) => Array.from({ length: 5 }, (_, i) => utterance(`L${String(i + 1)}`, id, long)),
    });
    await run(SUMMARY_JOB, { threadId });
    await run(SUMMARY_JOB, { threadId });
    await run(SUMMARY_JOB, { threadId });
    expect(sent).toEqual([2, 2, 1]);
    expect((await store.loadSummary(OWNER, threadId))?.throughEventId).toBe("L5");
  });

  it("writes the summary in English when the thread has no language", async () => {
    const { threadId, store, run } = await setup({ lang: null });
    await run(SUMMARY_JOB, { threadId });
    expect((await store.loadSummary(OWNER, threadId))?.lang).toBe("en");
  });
});

describe("summary enqueue", () => {
  it("keys the summary job by thread, so a second session end joins the open job", async () => {
    const { queue } = await setup();
    await enqueueSummary(queue.jobs, OWNER, "thread-1");
    expect(queue.enqueued[0]?.kind).toBe(SUMMARY_JOB);
    expect(queue.enqueued[0]?.options?.dedupeKey).toBe(`${SUMMARY_JOB}:thread-1`);
  });
});

describe("review prepare job", () => {
  it("writes the retrieval prompt once and leaves a prepared item alone on a rerun", async () => {
    const { reviews, run, clock } = await setup();
    const item = createReviewItem({
      id: "item-1",
      ownerId: OWNER,
      threadId: "thread-1",
      momentId: "moment-1",
      conceptLabel: "Limits",
      title: "Figure 1",
      now: clock.now(),
    });
    await reviews.createItem(item);
    await run(REVIEW_PREPARE_JOB, { itemId: item.id });
    const prepared = await reviews.getItem(OWNER, item.id);
    expect(prepared?.prompt).not.toBeNull();
    await run(REVIEW_PREPARE_JOB, { itemId: item.id });
    expect((await reviews.getItem(OWNER, item.id))?.prompt).toBe(prepared?.prompt);
  });
});

describe("due check", () => {
  it("schedules the next UTC day only while the owner still has items", async () => {
    const { reviews, queue, run, clock } = await setup();
    await run(REVIEW_DUE_JOB, {});
    expect(queue.enqueued).toHaveLength(0);
    const item = createReviewItem({
      id: "item-2",
      ownerId: OWNER,
      threadId: "thread-1",
      momentId: "moment-1",
      conceptLabel: "Limits",
      title: "Figure 1",
      now: clock.now(),
    });
    await reviews.createItem(item);
    await run(REVIEW_DUE_JOB, {});
    expect(queue.enqueued[0]?.kind).toBe(REVIEW_DUE_JOB);
    expect(queue.enqueued[0]?.options?.runAt).toEqual(new Date("2026-10-21T00:00:00Z"));
    expect(queue.enqueued[0]?.options?.dedupeKey).toBe(`${REVIEW_DUE_JOB}:${OWNER}:2026-10-21`);
  });

  it("keys the due check by owner and UTC day", async () => {
    const { queue } = await setup();
    await enqueueReviewDue(queue.jobs, OWNER, NOW);
    expect(queue.enqueued[0]?.options?.dedupeKey).toBe(`${REVIEW_DUE_JOB}:${OWNER}:2026-10-20`);
  });
});
