import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { describeWithDatabase } from "../../../testing/describe-with-database";
import { seedLearner, startSession, startThread } from "../../../testing/fixtures";
import { EntityNotFoundError } from "../../_shared/rows";

describeWithDatabase("session repository (PostgreSQL)", (database) => {
  it("starts a session inside a thread the learner owns", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const session = await startSession(repos, learnerId, thread.id);
    expect(session).toMatchObject({ threadId: thread.id, learnerId, endedAt: null, summary: null });
    expect(await repos.sessions.findById(learnerId, session.id)).toEqual(session);
  });

  it("refuses to start a session in another learner's thread", async () => {
    const { admin, repos } = database();
    const owner = await seedLearner(admin);
    const intruder = await seedLearner(admin);
    const thread = await startThread(repos, owner);
    await expect(startSession(repos, intruder, thread.id)).rejects.toThrow(EntityNotFoundError);
  });

  it("lists the sessions of a thread in start order", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const first = await startSession(repos, learnerId, thread.id);
    const second = await startSession(repos, learnerId, thread.id);
    const listed = await repos.sessions.listByThread(learnerId, thread.id);
    expect(listed.map((session) => session.id)).toEqual([first.id, second.id]);
  });

  it("ends a session once and stores its summary", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const session = await startSession(repos, learnerId, thread.id);
    const ended = await repos.sessions.end(learnerId, session.id, { turns: 3 });
    expect(ended.endedAt).toBeInstanceOf(Date);
    expect(ended.summary).toEqual({ turns: 3 });
    await expect(repos.sessions.end(learnerId, session.id, null)).rejects.toThrow(/open session/);
  });

  it("returns null for an unknown session id", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    expect(await repos.sessions.findById(learnerId, randomUUID())).toBeNull();
  });
});
