import { expect, it } from "vitest";
import { describeWithDatabase } from "../../../testing/describe-with-database";
import { recordEvent, seedLearner, startSession, startThread } from "../../../testing/fixtures";
import type { NewMoment } from "../../ports/moment-repository";

function momentFor(threadId: string, sessionId: string, turnId: string, title: string): NewMoment {
  return {
    threadId,
    sessionId,
    parentMomentId: null,
    turnId,
    title,
    spec: { kind: "plot" },
    userParams: { amplitude: 2 },
    thumbRef: null,
  };
}

describeWithDatabase("moment and event paging (PostgreSQL)", (database) => {
  it("pages a thread's moments newest first without gaps or repeats", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const session = await startSession(repos, learnerId, thread.id);
    const created: string[] = [];
    for (const title of ["first", "second", "third"]) {
      const turnId = await recordEvent(repos, learnerId, session.id);
      const moment = await repos.moments.append(
        learnerId,
        momentFor(thread.id, session.id, turnId, title),
      );
      created.push(moment.id);
    }
    const firstPage = await repos.moments.listPageByThread(learnerId, thread.id, { limit: 2 });
    const secondPage = await repos.moments.listPageByThread(learnerId, thread.id, {
      limit: 2,
      cursor: firstPage.nextCursor,
    });
    expect([...firstPage.items, ...secondPage.items].map((moment) => moment.id)).toEqual(
      [...created].reverse(),
    );
    expect(secondPage.nextCursor).toBeNull();
    expect((await repos.moments.latestByThread(learnerId, thread.id))?.id).toBe(created[2]);
  });

  it("pages the learner's events in id order and resumes after the last id of a page", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const session = await startSession(repos, learnerId, thread.id);
    const recorded: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      recorded.push(await recordEvent(repos, learnerId, session.id));
    }
    const firstPage = await repos.events.listAfter(learnerId, null, 2);
    const lastOfFirst = firstPage[firstPage.length - 1]?.id ?? null;
    const secondPage = await repos.events.listAfter(learnerId, lastOfFirst, 2);
    expect(firstPage.map((event) => event.id)).toEqual([...recorded].sort().slice(0, 2));
    expect(secondPage.map((event) => event.id)).toEqual([...recorded].sort().slice(2));
  });
});
