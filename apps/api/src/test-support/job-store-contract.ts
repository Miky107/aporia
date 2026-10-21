/* eslint-disable max-lines-per-function -- one shared suite; each case is a short scenario over the same store */
import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import type { JobStore, LeaseRef, NewJob } from "../ports/job-store.js";

// The behaviour every JobStore adapter must share. The memory store runs it in-process; the PostgreSQL store runs it
// against a real database. Each case works under its own owner and kind, so one database hosts all of them. Call this
// from inside a describe block; `makeStore` runs once per case.

const NOW = new Date("2026-10-20T12:00:00.000Z");
const LEASE_MS = 60_000;
const at = (ms: number): Date => new Date(NOW.getTime() + ms);

interface Scope {
  readonly ownerId: string;
  readonly kind: string;
}

function scope(): Scope {
  return { ownerId: randomUUID(), kind: `contract-${randomUUID()}` };
}

function newJob(owned: Scope, overrides: Partial<NewJob> = {}): NewJob {
  return {
    id: randomUUID(),
    kind: owned.kind,
    ownerId: owned.ownerId,
    payload: { n: 1 },
    runAt: NOW,
    maxAttempts: 3,
    dedupeKey: null,
    createdAt: NOW,
    ...overrides,
  };
}

function leaseOf(
  job: { readonly id: string; readonly ownerId: string },
  workerId: string,
): LeaseRef {
  return { id: job.id, ownerId: job.ownerId, workerId };
}

interface ClaimOptions {
  readonly leaseMs?: number;
  readonly limit?: number;
}

/** Binds a claim helper to one store, so each case reads `claim(kinds, workerId, now, options)`. */
function claimer(store: JobStore) {
  return (kinds: readonly string[], workerId: string, now: Date, options: ClaimOptions = {}) =>
    store.claim({
      kinds,
      workerId,
      now,
      leaseMs: options.leaseMs ?? LEASE_MS,
      limit: options.limit ?? 10,
    });
}

export function jobStoreContract(makeStore: () => JobStore): void {
  it("inserts a job and finds it only for its owner", async () => {
    const store = makeStore();
    const owned = scope();
    const job = newJob(owned, { payload: { hello: "world" } });
    const result = await store.insert(job);
    expect(result.created).toBe(true);
    expect(result.job).toMatchObject({
      id: job.id,
      kind: owned.kind,
      status: "queued",
      attempt: 0,
      payload: { hello: "world" },
      cancelRequested: false,
    });
    expect(await store.find(owned.ownerId, job.id)).toMatchObject({ id: job.id, status: "queued" });
    expect(await store.find(randomUUID(), job.id)).toBeNull();
  });

  it("returns the open job for a repeated dedupe key, scoped to the owner", async () => {
    const store = makeStore();
    const claim = claimer(store);
    const owned = scope();
    const first = await store.insert(newJob(owned, { dedupeKey: "same" }));
    const again = await store.insert(newJob(owned, { dedupeKey: "same" }));
    expect(again).toMatchObject({ created: false, job: { id: first.job.id } });
    const [claimed] = await claim([owned.kind], "w1", NOW);
    expect(claimed?.id).toBe(first.job.id);
    await store.settle(leaseOf(first.job, "w1"), NOW, { kind: "succeeded", resultRef: null });
    expect(await store.insert(newJob(owned, { dedupeKey: "same" }))).toMatchObject({
      created: true,
    });
    expect(
      await store.insert(newJob({ ...owned, ownerId: randomUUID() }, { dedupeKey: "same" })),
    ).toMatchObject({
      created: true,
    });
  });

  it("claims the oldest runnable jobs of the requested kinds up to the limit", async () => {
    const store = makeStore();
    const claim = claimer(store);
    const owned = scope();
    const other = `${owned.kind}-other`;
    const oldest = newJob(owned, { runAt: at(-3_000) });
    const middle = newJob(owned, { runAt: at(-1_000) });
    const newest = newJob(owned, { runAt: NOW });
    const later = newJob(owned, { runAt: at(10_000) });
    const unrelated = newJob({ ...owned, kind: other }, { runAt: at(-5_000) });
    await Promise.all([newest, later, middle, oldest, unrelated].map((job) => store.insert(job)));

    const first = await claim([owned.kind], "w1", NOW, { limit: 2 });
    expect(first.map((job) => job.id)).toEqual([oldest.id, middle.id]);
    expect(first.every((job) => job.status === "running" && job.attempt === 1)).toBe(true);
    expect((await claim([owned.kind], "w1", NOW)).map((job) => job.id)).toEqual([newest.id]);
    expect((await claim([other], "w2", NOW)).map((job) => job.id)).toEqual([unrelated.id]);
  });

  it("gives concurrent claimers disjoint jobs", async () => {
    const store = makeStore();
    const claim = claimer(store);
    const owned = scope();
    const jobs = Array.from({ length: 5 }, () => newJob(owned));
    await Promise.all(jobs.map((job) => store.insert(job)));
    const [a, b] = await Promise.all([
      claim([owned.kind], "wa", NOW, { limit: 3 }),
      claim([owned.kind], "wb", NOW, { limit: 3 }),
    ]);
    const ids = [...a, ...b].map((job) => job.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(jobs.map((job) => job.id).sort());
  });

  it("reclaims a job whose lease expired and counts the new attempt", async () => {
    const store = makeStore();
    const claim = claimer(store);
    const owned = scope();
    const job = newJob(owned);
    await store.insert(job);
    expect(await claim([owned.kind], "wa", NOW, { leaseMs: 1_000 })).toHaveLength(1);
    expect(await claim([owned.kind], "wb", at(500), { leaseMs: 1_000 })).toHaveLength(0);
    const [reclaimed] = await claim([owned.kind], "wb", at(2_000), { leaseMs: 1_000 });
    expect(reclaimed).toMatchObject({ id: job.id, attempt: 2, status: "running" });
  });

  it("fails a job whose lease expired with no attempts left", async () => {
    const store = makeStore();
    const claim = claimer(store);
    const owned = scope();
    const job = newJob(owned, { maxAttempts: 1 });
    await store.insert(job);
    await claim([owned.kind], "wa", NOW, { leaseMs: 1_000 });
    expect(await claim([owned.kind], "wb", at(2_000), { leaseMs: 1_000 })).toHaveLength(0);
    expect(await store.find(owned.ownerId, job.id)).toMatchObject({
      status: "failed",
      lastError: "lease expired",
    });
  });

  it("ends an expired lease as cancelled when the owner had asked to cancel", async () => {
    const store = makeStore();
    const claim = claimer(store);
    const owned = scope();
    const job = newJob(owned);
    await store.insert(job);
    await claim([owned.kind], "wa", NOW, { leaseMs: 1_000 });
    expect(await store.cancel(owned.ownerId, job.id, at(100))).toBe("cancel-requested");
    expect(await claim([owned.kind], "wb", at(2_000), { leaseMs: 1_000 })).toHaveLength(0);
    expect(await store.find(owned.ownerId, job.id)).toMatchObject({
      status: "cancelled",
      cancelRequested: true,
    });
  });

  it("applies heartbeats and settlements only to the current lease holder, once", async () => {
    const store = makeStore();
    const claim = claimer(store);
    const owned = scope();
    const job = newJob(owned);
    await store.insert(job);
    await claim([owned.kind], "wa", NOW);
    expect(await store.heartbeat(leaseOf(job, "wb"), NOW, LEASE_MS, null)).toBe("lost");
    expect(await store.heartbeat(leaseOf(job, "wa"), NOW, LEASE_MS, null)).toBe("held");
    expect(
      await store.settle(leaseOf(job, "wb"), NOW, { kind: "succeeded", resultRef: "stolen" }),
    ).toBe(false);
    expect(
      await store.settle(leaseOf(job, "wa"), NOW, { kind: "succeeded", resultRef: "done" }),
    ).toBe(true);
    expect(
      await store.settle(leaseOf(job, "wa"), NOW, { kind: "succeeded", resultRef: "again" }),
    ).toBe(false);
    expect(await store.find(owned.ownerId, job.id)).toMatchObject({
      status: "succeeded",
      resultRef: "done",
    });
  });

  it("extends the lease and records progress from a heartbeat", async () => {
    const store = makeStore();
    const claim = claimer(store);
    const owned = scope();
    const job = newJob(owned);
    await store.insert(job);
    await claim([owned.kind], "wa", NOW, { leaseMs: 1_000 });
    expect(await store.heartbeat(leaseOf(job, "wa"), at(500), 5_000, 0.5)).toBe("held");
    expect(await store.find(owned.ownerId, job.id)).toMatchObject({ progress: 0.5 });
    expect(await claim([owned.kind], "wb", at(2_000), { leaseMs: 1_000 })).toHaveLength(0);
    const [reclaimed] = await claim([owned.kind], "wb", at(6_000), { leaseMs: 1_000 });
    expect(reclaimed?.attempt).toBe(2);
  });

  it("reports cancel outcomes for queued, running, finished, unknown and foreign jobs", async () => {
    const store = makeStore();
    const claim = claimer(store);
    const owned = scope();
    const finished = newJob(owned, { runAt: at(-1_000) });
    const running = newJob(owned);
    const queued = newJob(owned, { runAt: at(10_000) });
    await Promise.all([finished, running, queued].map((job) => store.insert(job)));
    const [done] = await claim([owned.kind], "wa", NOW, { limit: 1 });
    expect(done?.id).toBe(finished.id);
    await store.settle(leaseOf(finished, "wa"), NOW, { kind: "succeeded", resultRef: null });
    await claim([owned.kind], "wa", NOW, { limit: 1 });

    expect(await store.cancel(owned.ownerId, queued.id, NOW)).toBe("cancelled");
    expect(await store.cancel(owned.ownerId, queued.id, NOW)).toBe("cancelled");
    expect(await store.cancel(owned.ownerId, running.id, NOW)).toBe("cancel-requested");
    expect(await store.cancel(owned.ownerId, running.id, NOW)).toBe("cancel-requested");
    expect(await store.cancel(owned.ownerId, finished.id, NOW)).toBe("finished");
    expect(await store.cancel(owned.ownerId, randomUUID(), NOW)).toBe("missing");
    expect(await store.cancel(randomUUID(), running.id, NOW)).toBe("missing");
    expect(await store.find(owned.ownerId, running.id)).toMatchObject({
      status: "running",
      cancelRequested: true,
    });
    expect(await store.find(owned.ownerId, queued.id)).toMatchObject({ status: "cancelled" });
  });

  it("ends a retry or a release as cancelled when the owner asked to cancel meanwhile", async () => {
    const store = makeStore();
    const claim = claimer(store);
    const owned = scope();
    const retried = newJob(owned, { runAt: at(-2_000) });
    const released = newJob(owned, { runAt: at(-1_000) });
    await Promise.all([retried, released].map((job) => store.insert(job)));
    await claim([owned.kind], "wa", NOW, { limit: 2 });
    await store.cancel(owned.ownerId, retried.id, NOW);
    await store.cancel(owned.ownerId, released.id, NOW);
    expect(
      await store.settle(leaseOf(retried, "wa"), NOW, {
        kind: "retry",
        runAt: at(1_000),
        error: "boom",
      }),
    ).toBe(true);
    expect(await store.settle(leaseOf(released, "wa"), NOW, { kind: "released" })).toBe(true);
    expect(await store.find(owned.ownerId, retried.id)).toMatchObject({
      status: "cancelled",
      lastError: "boom",
    });
    expect(await store.find(owned.ownerId, released.id)).toMatchObject({ status: "cancelled" });
  });

  it("requeues a retry at its runAt", async () => {
    const store = makeStore();
    const claim = claimer(store);
    const owned = scope();
    const job = newJob(owned);
    await store.insert(job);
    await claim([owned.kind], "wa", NOW);
    expect(
      await store.settle(leaseOf(job, "wa"), NOW, {
        kind: "retry",
        runAt: at(1_000),
        error: "boom",
      }),
    ).toBe(true);
    expect(await store.find(owned.ownerId, job.id)).toMatchObject({
      status: "queued",
      lastError: "boom",
      runAt: at(1_000),
    });
    expect(await claim([owned.kind], "wa", NOW)).toHaveLength(0);
    const [again] = await claim([owned.kind], "wa", at(1_000));
    expect(again).toMatchObject({ id: job.id, attempt: 2 });
  });

  it("gives back the attempt of a released job", async () => {
    const store = makeStore();
    const claim = claimer(store);
    const owned = scope();
    const job = newJob(owned);
    await store.insert(job);
    await claim([owned.kind], "wa", NOW);
    expect(await store.settle(leaseOf(job, "wa"), NOW, { kind: "released" })).toBe(true);
    expect(await store.find(owned.ownerId, job.id)).toMatchObject({ status: "queued", attempt: 0 });
    const [again] = await claim([owned.kind], "wa", NOW);
    expect(again?.attempt).toBe(1);
  });
}
