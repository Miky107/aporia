import { describe, expect, it } from "vitest";
import type { MomentRef } from "../domain/moment/moment.js";
import { createReviewItem } from "../domain/review/review-item.js";
import type { LearnerEvent, LearnerEventLog } from "../ports/learner-events.js";
import type { MomentReader } from "../ports/repositories.js";
import { createMemoryNotebookStore } from "../infrastructure/memory/notebook-store.js";
import { createThreadRepository } from "../infrastructure/memory/repositories.js";
import { createMemoryReviewStore } from "../infrastructure/memory/review-store.js";
import { createMemoryTables } from "../infrastructure/memory/tables.js";
import { createThreadProfiles } from "../infrastructure/shared/thread-profiles.js";
import { createNotebookService, type NotebookService } from "./notebook-service.js";
import { createThreadService, type ThreadService } from "./thread-service.js";

const OWNER = "learner-1";
const NOW = new Date("2026-10-20T15:00:00Z");
const silent = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

function logOver(events: readonly LearnerEvent[]): LearnerEventLog {
  return {
    listAfter: (_ownerId, afterId, limit) => {
      const start = afterId === null ? 0 : events.findIndex((event) => event.id === afterId) + 1;
      return Promise.resolve(events.slice(start, start + limit));
    },
  };
}

function event(
  id: string,
  threadId: string,
  type: string,
  payload: LearnerEvent["payload"],
): LearnerEvent {
  return { id, sessionId: "session-1", threadId, createdAt: NOW, type, payload };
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

/** Builds the event log from the id of the thread the setup creates, so events can name it. */
async function setup(buildEvents: (threadId: string) => LearnerEvent[] = () => []) {
  const clock = { now: () => NOW };
  let next = 0;
  const ids = { next: () => `id-${String(++next)}` };
  const tables = createMemoryTables();
  const repository = createThreadRepository({ tables, clock, ids }, createThreadProfiles());
  const store = createMemoryNotebookStore(tables);
  const threads: ThreadService = createThreadService({
    threads: repository,
    logger: silent,
    clock,
  });
  const thread = await threads.create({ ownerId: OWNER, goal: "Limits", lang: "en" });
  const figures = [
    figure("moment-1", thread.id, 1),
    figure("moment-2", thread.id, 2),
    figure("moment-other", "thread-other", 3),
  ];
  const moments: MomentReader = {
    findById: (_ownerId, momentId) => Promise.resolve(figures.find((item) => item.id === momentId)),
    listByThread: (_ownerId, threadId) =>
      Promise.resolve(figures.filter((item) => item.threadId === threadId)),
  };
  const reviews = createMemoryReviewStore(tables);
  const service: NotebookService = createNotebookService({
    threads,
    store,
    events: logOver(buildEvents(thread.id)),
    moments,
    reviews,
    clock,
  });
  return { service, threads, reviews, threadId: thread.id };
}

/** One thread with a question, four explanations about it, and two pins; one pin belongs to another thread. */
function fixtureEvents(threadId: string): LearnerEvent[] {
  return [
    event("e1", threadId, "user.utterance", { text: "what is a limit" }),
    event("e2", threadId, "moment.pin", { momentId: "moment-1", pinnedName: "Limit graph" }),
    event("e3", threadId, "moment.pin", { momentId: "moment-2", pinnedName: "" }),
    event("e4", "thread-other", "moment.pin", {
      momentId: "moment-other",
      pinnedName: "Elsewhere",
    }),
    event("e5", threadId, "interpretation.made", { request: "explanation", utteranceId: "e1" }),
    event("e6", threadId, "interpretation.made", { request: "explanation", utteranceId: "e1" }),
    event("e7", threadId, "interpretation.made", { request: "explanation", utteranceId: "e1" }),
    event("e8", threadId, "interpretation.made", { request: "explanation", utteranceId: "e1" }),
  ];
}

describe("notebook sections", () => {
  it("shows pins with their figure number, naming unnamed pins after the figure", async () => {
    const { service, threadId } = await setup(fixtureEvents);
    const notebook = await service.forThread(OWNER, threadId);
    expect(notebook.discovered).toMatchObject([
      { text: "Limit graph", momentId: "moment-1", figNumber: 1 },
      { text: "Figure 2", momentId: "moment-2", figNumber: 2 },
    ]);
  });

  it("lists questions in pending with a closed flag, closed once a later prediction works them through", async () => {
    const { service, threadId } = await setup((id) => [
      event("e1", id, "user.utterance", { text: "why does it rise" }),
      event("i1", id, "interpretation.made", { utteranceId: "e1", intent: "question" }),
      event("e2", id, "user.utterance", { text: "up" }),
      event("i2", id, "interpretation.made", {
        utteranceId: "e2",
        intent: "prediction",
        prediction: { kind: "direction", value: "up", span: "up" },
      }),
      event("e3", id, "user.utterance", { text: "and how far" }),
      event("i3", id, "interpretation.made", { utteranceId: "e3", intent: "question" }),
    ]);
    const notebook = await service.forThread(OWNER, threadId);
    expect(notebook.pending).toEqual([
      { text: "why does it rise", momentId: null, nodeId: "q_i1", closed: true },
      { text: "and how far", momentId: null, nodeId: "q_i3", closed: false },
    ]);
  });

  it("lists a figure that has no prompt yet in toReview, showing its title", async () => {
    const { service, reviews, threadId } = await setup();
    const item = createReviewItem({
      id: "item-1",
      ownerId: OWNER,
      threadId,
      momentId: "moment-1",
      conceptLabel: "Limits",
      title: "Figure 1",
      now: NOW,
    });
    await reviews.createItem(item);
    const notebook = await service.forThread(OWNER, threadId);
    expect(notebook.toReview).toMatchObject([{ itemId: "item-1", text: "Figure 1", figNumber: 1 }]);
  });
});

describe("explanation pages", () => {
  it("pages explanations oldest first and walks every one exactly once", async () => {
    const { service, threadId } = await setup(fixtureEvents);
    const first = await service.forThread(OWNER, threadId, { limit: 3 });
    expect(first.explanations.map((line) => line.eventId)).toEqual(["e5", "e6", "e7"]);
    expect(first.nextCursor).not.toBeNull();
    const second = await service.forThread(OWNER, threadId, { limit: 3, cursor: first.nextCursor });
    expect(second.explanations.map((line) => line.eventId)).toEqual(["e8"]);
    expect(second.nextCursor).toBeNull();
    expect(second.explanations[0]?.text).toBe("what is a limit");
  });

  it("defaults to a page size that covers a small notebook without options", async () => {
    const { service, threadId } = await setup(fixtureEvents);
    const notebook = await service.forThread(OWNER, threadId);
    expect(notebook.explanations).toHaveLength(4);
    expect(notebook.nextCursor).toBeNull();
  });

  it("rejects a limit outside 1 to 200 as invalid", async () => {
    const { service, threadId } = await setup(fixtureEvents);
    await expect(service.forThread(OWNER, threadId, { limit: 0 })).rejects.toMatchObject({
      kind: "invalid",
    });
    await expect(service.forThread(OWNER, threadId, { limit: 201 })).rejects.toMatchObject({
      kind: "invalid",
    });
  });
});

describe("reading the notebook", () => {
  it("returns the same notebook on a repeated read, with no duplicated entries", async () => {
    const { service, threadId } = await setup(fixtureEvents);
    const first = await service.forThread(OWNER, threadId);
    const second = await service.forThread(OWNER, threadId);
    expect(second).toEqual(first);
  });

  it("refuses a thread the owner does not have as not_found", async () => {
    const { service, threads } = await setup();
    const foreign = await threads.create({ ownerId: "someone-else", goal: "Other", lang: "en" });
    await expect(service.forThread(OWNER, foreign.id)).rejects.toMatchObject({ kind: "not_found" });
  });

  it("pages the due cross-thread review items, earliest due first, and leaves out items not yet due", async () => {
    const { service, reviews, threadId } = await setup();
    const DAY_MS = 24 * 60 * 60_000;
    // Created two days back, so each item is due at NOW; the minute offsets fix the order.
    for (const [index, momentId] of ["moment-1", "moment-2", "moment-other"].entries()) {
      const now = new Date(NOW.getTime() - 2 * DAY_MS + index * 60_000);
      const item = createReviewItem({
        id: `item-${String(index)}`,
        ownerId: OWNER,
        threadId,
        momentId,
        conceptLabel: "Limits",
        title: momentId,
        now,
      });
      await reviews.createItem(item);
      await reviews.setPrompt(OWNER, item.id, "Why does a limit exist?");
    }
    const later = createReviewItem({
      id: "item-later",
      ownerId: OWNER,
      threadId,
      momentId: "moment-later",
      conceptLabel: "Limits",
      title: "later",
      now: NOW,
    });
    await reviews.createItem(later);
    await reviews.setPrompt(OWNER, later.id, "Not due yet");
    const first = await service.crossThreadReview(OWNER, { limit: 2 });
    expect(first.items.map((item) => item.itemId)).toEqual(["item-0", "item-1"]);
    const second = await service.crossThreadReview(OWNER, { limit: 2, cursor: first.nextCursor });
    expect(second.items.map((item) => item.itemId)).toEqual(["item-2"]);
    expect(second.nextCursor).toBeNull();
  });
});
