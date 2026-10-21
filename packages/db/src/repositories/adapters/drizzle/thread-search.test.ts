import { expect, it } from "vitest";
import { describeWithDatabase } from "../../../testing/describe-with-database";
import { recordEvent, seedLearner, startSession, startThread } from "../../../testing/fixtures";

describeWithDatabase("thread lang and search (PostgreSQL)", (database) => {
  it("stores a valid lang tag and rejects a malformed one", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const updated = await repos.threads.setLang(learnerId, thread.id, "es-MX");
    expect(updated.lang).toBe("es-MX");
    await expect(repos.threads.setLang(learnerId, thread.id, "not a tag!")).rejects.toThrow(
      RangeError,
    );
  });

  it("matches thread titles and summary text, and hides archived threads unless asked for them", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const byTitle = await startThread(repos, learnerId, "Calculus notes");
    const bySummary = await startThread(repos, learnerId, "Untitled");
    const archived = await startThread(repos, learnerId, "Calculus archive");
    const session = await startSession(repos, learnerId, bySummary.id);
    const eventId = await recordEvent(repos, learnerId, session.id);
    await repos.threadSummaries.upsertThreadSummary(learnerId, {
      threadId: bySummary.id,
      text: "derivative of sine",
      lang: "en",
      sourceEventIds: [eventId],
      lastEventId: eventId,
    });
    await repos.threads.archive(learnerId, archived.id);

    const titleHits = await repos.threads.search(learnerId, { query: "calculus", limit: 10 });
    expect(titleHits.map((thread) => thread.id)).toEqual([byTitle.id]);

    const summaryHits = await repos.threads.search(learnerId, { query: "derivative", limit: 10 });
    expect(summaryHits.map((thread) => thread.id)).toEqual([bySummary.id]);

    const archivedHits = await repos.threads.search(learnerId, {
      query: "calculus",
      state: "archived",
      limit: 10,
    });
    expect(archivedHits.map((thread) => thread.id)).toEqual([archived.id]);
  });

  it("does not return another learner's threads", async () => {
    const { admin, repos } = database();
    const owner = await seedLearner(admin);
    const other = await seedLearner(admin);
    await startThread(repos, owner, "Calculus notes");
    expect(await repos.threads.search(other, { query: "calculus", limit: 10 })).toEqual([]);
  });
});
