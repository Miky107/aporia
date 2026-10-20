import { expect, it } from "vitest";
import { describeWithDatabase } from "../../../testing/describe-with-database";
import { expectDbError } from "../../../testing/expect-db-error";
import { newTestUlid, seedLearner, startSession, startThread } from "../../../testing/fixtures";

describeWithDatabase("event repository (PostgreSQL)", (database) => {
  it("appends an event and returns the stored record", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const session = await startSession(repos, learnerId, (await startThread(repos, learnerId)).id);
    const id = newTestUlid();
    const record = await repos.events.append(learnerId, {
      id,
      sessionId: session.id,
      type: "turn.user",
      payload: { text: "hello" },
      causationId: null,
    });
    expect(record).toMatchObject({ id, sessionId: session.id, type: "turn.user", payload: { text: "hello" } });
  });

  it("returns null when the same event id is appended twice", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const session = await startSession(repos, learnerId, (await startThread(repos, learnerId)).id);
    const input = { id: newTestUlid(), sessionId: session.id, type: "turn.user", payload: {}, causationId: null };
    expect(await repos.events.append(learnerId, input)).not.toBeNull();
    expect(await repos.events.append(learnerId, input)).toBeNull();
  });

  it("rejects ids that are not ULIDs before touching the database", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const session = await startSession(repos, learnerId, (await startThread(repos, learnerId)).id);
    await expect(
      repos.events.append(learnerId, { id: "evt-1", sessionId: session.id, type: "x", payload: {}, causationId: null }),
    ).rejects.toThrow(RangeError);
  });

  it("lists a session's events ordered by id and hides other learners' events", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const otherId = await seedLearner(admin);
    const session = await startSession(repos, learnerId, (await startThread(repos, learnerId)).id);
    const ids = [newTestUlid(), newTestUlid()].sort();
    for (const id of [...ids].reverse()) {
      await repos.events.append(learnerId, { id, sessionId: session.id, type: "t", payload: {}, causationId: null });
    }
    const listed = await repos.events.listBySession(learnerId, session.id);
    expect(listed.map((event) => event.id)).toEqual(ids);
    expect(await repos.events.listBySession(otherId, session.id)).toEqual([]);
  });

  it("refuses to append into a session owned by another learner", async () => {
    const { admin, repos } = database();
    const owner = await seedLearner(admin);
    const intruder = await seedLearner(admin);
    const session = await startSession(repos, owner, (await startThread(repos, owner)).id);
    const attempt = repos.events.append(intruder, {
      id: newTestUlid(),
      sessionId: session.id,
      type: "t",
      payload: {},
      causationId: null,
    });
    await expectDbError(attempt, /row-level security/);
  });
});
