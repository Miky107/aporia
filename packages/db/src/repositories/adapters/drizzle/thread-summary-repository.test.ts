import { expect, it } from "vitest";
import { MAX_SUMMARY_SOURCE_EVENTS } from "../../../schema/interaction/thread_summaries";
import { describeWithDatabase } from "../../../testing/describe-with-database";
import {
  newTestUlid,
  recordEvent,
  seedLearner,
  startSession,
  startThread,
} from "../../../testing/fixtures";
import { EntityNotFoundError } from "../../_shared/rows";
import type { NewThreadSummary } from "../../ports/thread-summary-repository";

function summaryFor(threadId: string, eventId: string, text: string): NewThreadSummary {
  return { threadId, text, lang: "en", sourceEventIds: [eventId], lastEventId: eventId };
}

describeWithDatabase("thread summary repository (PostgreSQL)", (database) => {
  it("returns null before the first summary, then stores it", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const session = await startSession(repos, learnerId, thread.id);
    const eventId = await recordEvent(repos, learnerId, session.id);
    expect(await repos.threadSummaries.getThreadSummary(learnerId, thread.id)).toBeNull();
    const stored = await repos.threadSummaries.upsertThreadSummary(
      learnerId,
      summaryFor(thread.id, eventId, "first"),
    );
    expect(stored.text).toBe("first");
    expect(await repos.threadSummaries.getThreadSummary(learnerId, thread.id)).toEqual(stored);
  });

  it("replaces the summary on a repeated upsert and bumps updatedAt", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const session = await startSession(repos, learnerId, thread.id);
    const eventA = await recordEvent(repos, learnerId, session.id);
    const eventB = await recordEvent(repos, learnerId, session.id);
    const first = await repos.threadSummaries.upsertThreadSummary(
      learnerId,
      summaryFor(thread.id, eventA, "first"),
    );
    const second = await repos.threadSummaries.upsertThreadSummary(
      learnerId,
      summaryFor(thread.id, eventB, "second"),
    );
    expect(second.text).toBe("second");
    expect(second.lastEventId).toBe(eventB);
    expect(second.updatedAt.getTime()).toBeGreaterThan(first.updatedAt.getTime());
    expect(await repos.threadSummaries.getThreadSummary(learnerId, thread.id)).toEqual(second);
  });
});

describeWithDatabase("thread summary access (PostgreSQL)", (database) => {
  it("hides another learner's summary and refuses a thread the learner cannot see", async () => {
    const { admin, repos } = database();
    const owner = await seedLearner(admin);
    const other = await seedLearner(admin);
    const thread = await startThread(repos, owner);
    const session = await startSession(repos, owner, thread.id);
    const eventId = await recordEvent(repos, owner, session.id);
    await repos.threadSummaries.upsertThreadSummary(
      owner,
      summaryFor(thread.id, eventId, "private"),
    );
    expect(await repos.threadSummaries.getThreadSummary(other, thread.id)).toBeNull();
    await expect(
      repos.threadSummaries.upsertThreadSummary(other, summaryFor(thread.id, eventId, "intruder")),
    ).rejects.toThrow(EntityNotFoundError);
  });

  it("rejects more source events than the limit", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const tooMany = Array.from({ length: MAX_SUMMARY_SOURCE_EVENTS + 1 }, () => newTestUlid());
    await expect(
      repos.threadSummaries.upsertThreadSummary(learnerId, {
        threadId: thread.id,
        text: "x",
        lang: "en",
        sourceEventIds: tooMany,
        lastEventId: newTestUlid(),
      }),
    ).rejects.toThrow(RangeError);
  });
});
