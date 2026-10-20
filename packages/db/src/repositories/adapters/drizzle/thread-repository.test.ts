import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { describeWithDatabase } from "../../../testing/describe-with-database";
import { seedLearner, startThread } from "../../../testing/fixtures";
import { EntityNotFoundError } from "../../_shared/rows";

describeWithDatabase("thread repository (PostgreSQL)", (database) => {
  it("creates an active thread and reads it back", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const created = await startThread(repos, learnerId, "Derivatives");
    expect(created).toMatchObject({ title: "Derivatives", mode: "learn", state: "active", lastMomentId: null });
    expect(await repos.threads.findById(learnerId, created.id)).toEqual(created);
  });

  it("hides threads from other learners", async () => {
    const { admin, repos } = database();
    const owner = await seedLearner(admin);
    const other = await seedLearner(admin);
    const created = await startThread(repos, owner);
    expect(await repos.threads.findById(other, created.id)).toBeNull();
    expect(await repos.threads.listByLearner(other)).toEqual([]);
  });

  it("rejects titles longer than the contract limit of 80 characters", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    await expect(startThread(repos, learnerId, "x".repeat(81))).rejects.toThrow(RangeError);
  });

  it("changes state of open threads", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const paused = await repos.threads.setState(learnerId, thread.id, "paused");
    expect(paused.state).toBe("paused");
  });

  it("archives threads, hides them from listings and refuses setState afterwards", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const archived = await repos.threads.archive(learnerId, thread.id);
    expect(archived.state).toBe("archived");
    expect(await repos.threads.archive(learnerId, thread.id)).toMatchObject({ state: "archived" });
    expect(await repos.threads.listByLearner(learnerId)).toEqual([]);
    await expect(repos.threads.setState(learnerId, thread.id, "active")).rejects.toThrow(EntityNotFoundError);
  });

  it("returns null for an unknown thread id", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    expect(await repos.threads.findById(learnerId, randomUUID())).toBeNull();
  });
});
