import { describe, expect, it } from "vitest";
import type { MomentRef } from "../domain/moment/moment.js";
import type { ConceptReader } from "../ports/concepts.js";
import type { EnqueueOptions, Job, JobQueue } from "../ports/jobs.js";
import type { MomentReader } from "../ports/repositories.js";
import { createFakeNotebookModel } from "../infrastructure/memory/fake-notebook-model.js";
import { createThreadRepository } from "../infrastructure/memory/repositories.js";
import { createMemoryReviewStore } from "../infrastructure/memory/review-store.js";
import { createMemoryTables } from "../infrastructure/memory/tables.js";
import { createThreadProfiles } from "../infrastructure/shared/thread-profiles.js";
import { createReviewService } from "./review-service.js";

const OWNER = "learner-1";
const NOW = new Date("2026-10-20T10:00:00Z");
const DAY_MS = 24 * 60 * 60 * 1000;
const VERDICT_WORDS = /\b(correct|incorrect|wrong|right|score|grade|outcome|verdict)\b/i;

interface Enqueued {
  readonly kind: string;
  readonly options: EnqueueOptions | undefined;
}

/** Records enqueues; the jobs themselves are not run here. */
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

function figure(id: string, threadId: string, figNumber: number): MomentRef {
  return {
    id,
    threadId,
    sessionId: "session-1",
    turnId: `turn-${id}`,
    title: `Figure ${String(figNumber)}`,
    figNumber,
    pinnedName: null,
  };
}

async function setup(model = createFakeNotebookModel()) {
  const clock = { now: () => NOW };
  let next = 0;
  const ids = { next: () => `id-${String(++next)}` };
  const tables = createMemoryTables();
  const threads = createThreadRepository({ tables, clock, ids }, createThreadProfiles());
  const thread = await threads.create({ ownerId: OWNER, goal: "Limits", lang: "en" });
  const figures = new Map<string, MomentRef>([
    ["moment-1", figure("moment-1", thread.id, 1)],
    ["moment-2", figure("moment-2", thread.id, 2)],
    ["moment-other", figure("moment-other", "thread-other", 3)],
  ]);
  const moments: MomentReader = {
    findById: (_ownerId, momentId) => Promise.resolve(figures.get(momentId)),
    listByThread: () => Promise.resolve([...figures.values()]),
  };
  const concepts: ConceptReader = {
    conceptForMoment: (_ownerId, momentId) =>
      Promise.resolve(momentId === "moment-1" ? "Limits" : null),
    labelFor: () => Promise.resolve(null),
  };
  const queue = recordingQueue();
  const reviews = createMemoryReviewStore(tables);
  const service = createReviewService({
    reviews,
    threads,
    moments,
    concepts,
    model,
    jobs: queue.jobs,
    ids,
    clock,
  });
  return { service, reviews, queue, threadId: thread.id };
}

describe("review item creation on pin", () => {
  it("creates one item per moment, is idempotent, and schedules the due check with the first item", async () => {
    const { service, queue, threadId } = await setup();
    const first = await service.createForPin(OWNER, threadId, "moment-1");
    const again = await service.createForPin(OWNER, threadId, "moment-1");
    expect(again.id).toBe(first.id);
    await service.createForPin(OWNER, threadId, "moment-2");
    expect(queue.enqueued.map((entry) => entry.kind)).toEqual([
      "review.prepare",
      "review.due",
      "review.prepare",
    ]);
    expect(queue.enqueued[0]?.options?.dedupeKey).toBe(`review.prepare:${first.id}`);
    expect(queue.enqueued[1]?.options?.dedupeKey).toBe(`review.due:${OWNER}:2026-10-20`);
    expect(queue.enqueued[1]?.options?.runAt).toEqual(first.createdAt);
  });

  it("refuses to create an item for a moment of another thread", async () => {
    const { service, threadId } = await setup();
    await expect(service.createForPin(OWNER, threadId, "moment-other")).rejects.toMatchObject({
      kind: "not_found",
    });
  });
});

describe("answering a review item", () => {
  it("returns not_found for an unknown item", async () => {
    const { service } = await setup();
    await expect(
      service.answer(OWNER, "missing", "a sequence heads somewhere", NOW),
    ).rejects.toMatchObject({ kind: "not_found" });
  });

  it("returns conflict while the item has no prompt yet", async () => {
    const { service, threadId } = await setup();
    const item = await service.createForPin(OWNER, threadId, "moment-1");
    await expect(
      service.answer(OWNER, item.id, "a sequence heads somewhere", NOW),
    ).rejects.toMatchObject({ kind: "conflict" });
  });

  it("refuses an empty answer as invalid", async () => {
    const { service, reviews, threadId } = await setup();
    const item = await service.createForPin(OWNER, threadId, "moment-1");
    await reviews.setPrompt(OWNER, item.id, "What does a limit describe?");
    await expect(service.answer(OWNER, item.id, "   ", NOW)).rejects.toMatchObject({
      kind: "invalid",
    });
  });

  it("reschedules a graded answer and replies without any verdict words", async () => {
    const { service, reviews, threadId } = await setup(
      createFakeNotebookModel({ outcome: "full" }),
    );
    const item = await service.createForPin(OWNER, threadId, "moment-1");
    await reviews.setPrompt(OWNER, item.id, "What does a limit describe?");
    const reply = await service.answer(OWNER, item.id, "where the sequence heads", NOW);
    const stored = await reviews.getItem(OWNER, item.id);
    expect(stored?.dueAt.getTime()).toBeGreaterThan(item.dueAt.getTime());
    expect(reply.nextDueAt).toEqual(stored?.dueAt);
    expect(reply.mode).toBe("move_on");
    expect(reply.reply).not.toMatch(VERDICT_WORDS);
  });

  it("keeps the schedule when the answer is unclear", async () => {
    const { service, reviews, threadId } = await setup(
      createFakeNotebookModel({ outcome: "unclear" }),
    );
    const item = await service.createForPin(OWNER, threadId, "moment-1");
    await reviews.setPrompt(OWNER, item.id, "What does a limit describe?");
    const reply = await service.answer(OWNER, item.id, "not sure", NOW);
    const stored = await reviews.getItem(OWNER, item.id);
    expect(stored?.dueAt.getTime()).toBe(item.dueAt.getTime());
    expect(reply.nextDueAt.getTime()).toBe(item.dueAt.getTime());
    expect(reply.mode).toBe("clarify");
    expect(reply.reply.length).toBeGreaterThan(0);
  });
});

describe("next item and summary", () => {
  it("offers a prepared item once it is due, and counts it", async () => {
    const { service, reviews, threadId } = await setup();
    const item = await service.createForPin(OWNER, threadId, "moment-1");
    await reviews.setPrompt(OWNER, item.id, "What is a limit?");
    expect(await service.next(OWNER, NOW)).toBeNull();
    const later = new Date(NOW.getTime() + 2 * DAY_MS);
    const prompt = await service.next(OWNER, later);
    expect(prompt?.itemId).toBe(item.id);
    expect(prompt?.text).toBe("What is a limit?");
    expect((await service.summary(OWNER, later)).dueCount).toBe(1);
  });
});
