import { expect, it } from "vitest";
import { describeWithDatabase } from "../../../testing/describe-with-database";
import { recordEvent, seedLearner, startSession, startThread } from "../../../testing/fixtures";
import { EntityNotFoundError } from "../../_shared/rows";
import type { NewMoment } from "../../ports/moment-repository";

function moment(threadId: string, sessionId: string, turnId: string, overrides: Partial<NewMoment> = {}): NewMoment {
  return {
    threadId,
    sessionId,
    parentMomentId: null,
    turnId,
    title: "Curva",
    spec: { kind: "plot" },
    userParams: { amplitude: 2 },
    thumbRef: null,
    pinnedName: null,
    ...overrides,
  };
}

describeWithDatabase("moment repository (PostgreSQL)", (database) => {
  it("assigns fig numbers 1, 2 and advances threads.last_moment_id", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const session = await startSession(repos, learnerId, thread.id);
    const turnA = await recordEvent(repos, learnerId, session.id);
    const turnB = await recordEvent(repos, learnerId, session.id);
    const first = await repos.moments.append(learnerId, moment(thread.id, session.id, turnA));
    const second = await repos.moments.append(learnerId, moment(thread.id, session.id, turnB, { parentMomentId: first.id }));
    expect([first.figNumber, second.figNumber]).toEqual([1, 2]);
    expect(second.parentMomentId).toBe(first.id);
    expect((await repos.threads.findById(learnerId, thread.id))?.lastMomentId).toBe(second.id);
  });

  it("assigns unique fig numbers under concurrent appends", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const session = await startSession(repos, learnerId, thread.id);
    const turns = await Promise.all(Array.from({ length: 5 }, () => recordEvent(repos, learnerId, session.id)));
    const created = await Promise.all(
      turns.map((turnId) => repos.moments.append(learnerId, moment(thread.id, session.id, turnId))),
    );
    expect(created.map((item) => item.figNumber).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
  });

  it("lists moments of a thread ordered by fig number", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const session = await startSession(repos, learnerId, thread.id);
    const turn = await recordEvent(repos, learnerId, session.id);
    const created = await repos.moments.append(learnerId, moment(thread.id, session.id, turn));
    expect(await repos.moments.listByThread(learnerId, thread.id)).toEqual([created]);
    expect(await repos.moments.findById(learnerId, created.id)).toEqual(created);
  });

  it("rejects a session that belongs to a different thread", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const threadA = await startThread(repos, learnerId, "A");
    const threadB = await startThread(repos, learnerId, "B");
    const sessionB = await startSession(repos, learnerId, threadB.id);
    const turn = await recordEvent(repos, learnerId, sessionB.id);
    await expect(repos.moments.append(learnerId, moment(threadA.id, sessionB.id, turn))).rejects.toThrow(
      EntityNotFoundError,
    );
  });

  it("rejects titles and pinned names over their contract limits", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const session = await startSession(repos, learnerId, thread.id);
    const turn = await recordEvent(repos, learnerId, session.id);
    await expect(
      repos.moments.append(learnerId, moment(thread.id, session.id, turn, { title: "x".repeat(81) })),
    ).rejects.toThrow(/moment\.title/);
    await expect(
      repos.moments.append(learnerId, moment(thread.id, session.id, turn, { pinnedName: "y".repeat(61) })),
    ).rejects.toThrow(/moment\.pinnedName/);
  });
});
