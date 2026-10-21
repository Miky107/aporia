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
    expect(created).toMatchObject({
      title: "Derivatives",
      mode: "learn",
      state: "active",
      lastMomentId: null,
    });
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
});

describeWithDatabase("thread repository archive (PostgreSQL)", (database) => {
  it("archives threads, hides them from listings and refuses setState afterwards", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId);
    const archived = await repos.threads.archive(learnerId, thread.id);
    expect(archived.state).toBe("archived");
    expect(await repos.threads.archive(learnerId, thread.id)).toMatchObject({ state: "archived" });
    expect(await repos.threads.listByLearner(learnerId)).toEqual([]);
    await expect(repos.threads.setState(learnerId, thread.id, "active")).rejects.toThrow(
      EntityNotFoundError,
    );
  });

  it("restores an archived thread to the listings and reads an active one back unchanged", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId, "Derivatives");
    await repos.threads.archive(learnerId, thread.id);
    const restored = await repos.threads.unarchive(learnerId, thread.id);
    expect(restored).toMatchObject({ id: thread.id, title: "Derivatives", state: "active" });
    expect(await repos.threads.listByLearner(learnerId)).toEqual([restored]);
    expect(await repos.threads.unarchive(learnerId, thread.id)).toEqual(restored);
    expect(await repos.threads.setState(learnerId, thread.id, "paused")).toMatchObject({
      state: "paused",
    });
  });

  it("answers not found to another learner's unarchive and keeps the thread archived", async () => {
    const { admin, repos } = database();
    const owner = await seedLearner(admin);
    const other = await seedLearner(admin);
    const thread = await startThread(repos, owner);
    await repos.threads.archive(owner, thread.id);
    await expect(repos.threads.unarchive(other, thread.id)).rejects.toThrow(EntityNotFoundError);
    expect(await repos.threads.findById(owner, thread.id)).toMatchObject({ state: "archived" });
  });
});

describeWithDatabase("thread repository listings (PostgreSQL)", (database) => {
  it("lists by state: active and paused threads by default, archived ones only when asked for", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const active = await startThread(repos, learnerId, "Activo");
    const paused = await startThread(repos, learnerId, "Pausado");
    const archived = await startThread(repos, learnerId, "Archivado");
    await repos.threads.setState(learnerId, paused.id, "paused");
    await repos.threads.archive(learnerId, archived.id);
    const ids = (threads: readonly { readonly id: string }[]) =>
      threads.map((thread) => thread.id).sort();
    expect(ids(await repos.threads.listByLearner(learnerId))).toEqual(
      [active.id, paused.id].sort(),
    );
    expect(ids(await repos.threads.listByLearner(learnerId, { state: "paused" }))).toEqual([
      paused.id,
    ]);
    expect(ids(await repos.threads.listByLearner(learnerId, { state: "archived" }))).toEqual([
      archived.id,
    ]);
    expect(await repos.threads.listByLearner(learnerId, { state: "closed" })).toEqual([]);
  });

  it("stores the engine position without touching updatedAt and hides it from other learners", async () => {
    const { admin, repos } = database();
    const owner = await seedLearner(admin);
    const other = await seedLearner(admin);
    const created = await startThread(repos, owner);
    expect(await repos.threads.readEngine(owner, created.id)).toBeNull();

    const engine = { state: "orient", turnsInState: 2, exitStep: 0 };
    await repos.threads.saveEngine(owner, created.id, engine);
    await repos.threads.saveEngine(other, created.id, {
      state: "aporia",
      turnsInState: 0,
      exitStep: 0,
    });

    expect(await repos.threads.readEngine(owner, created.id)).toEqual(engine);
    expect(await repos.threads.readEngine(other, created.id)).toBeNull();
    expect((await repos.threads.findById(owner, created.id))?.updatedAt).toEqual(created.updatedAt);
  });

  it("saves the mode with the engine and reads who set it", async () => {
    const { admin, repos } = database();
    const owner = await seedLearner(admin);
    const created = await startThread(repos, owner);
    expect(created.modeSource).toBe("pending");
    const stance = { mode: "debug", source: "person", streak: 0 };
    await repos.threads.saveEngine(owner, created.id, { state: "orient", stance }, "debug");
    expect(await repos.threads.findById(owner, created.id)).toMatchObject({
      mode: "debug",
      modeSource: "person",
    });
  });

  it("returns null for an unknown thread id", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    expect(await repos.threads.findById(learnerId, randomUUID())).toBeNull();
  });
});

describeWithDatabase("thread repository rename (PostgreSQL)", (database) => {
  it("renames open threads and bumps updatedAt", async () => {
    const { admin, repos } = database();
    const learnerId = await seedLearner(admin);
    const thread = await startThread(repos, learnerId, "Derivatives");
    const renamed = await repos.threads.rename(learnerId, thread.id, "Limits");
    expect(renamed).toMatchObject({ id: thread.id, title: "Limits" });
    expect(renamed.updatedAt.getTime()).toBeGreaterThanOrEqual(thread.updatedAt.getTime());
    expect(await repos.threads.findById(learnerId, thread.id)).toEqual(renamed);
  });

  it("refuses to rename archived or foreign threads and titles over 80 characters", async () => {
    const { admin, repos } = database();
    const owner = await seedLearner(admin);
    const other = await seedLearner(admin);
    const thread = await startThread(repos, owner);
    await expect(repos.threads.rename(other, thread.id, "Mine now")).rejects.toThrow(
      EntityNotFoundError,
    );
    await expect(repos.threads.rename(owner, thread.id, "x".repeat(81))).rejects.toThrow(
      RangeError,
    );
    await repos.threads.archive(owner, thread.id);
    await expect(repos.threads.rename(owner, thread.id, "Too late")).rejects.toThrow(
      EntityNotFoundError,
    );
  });
});
