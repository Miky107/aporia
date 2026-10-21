/* eslint-disable max-lines-per-function -- each case starts a worker and waits on it; the setup is shared */
import { afterEach, describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { systemClock } from "../../adapters/system/clock.js";
import { uuidGenerator } from "../../adapters/system/ids.js";
import { createMemoryJobStore } from "../../infrastructure/memory/job-store.js";
import type { JobStore, StoredJob } from "../../ports/job-store.js";
import type { JobQueue, JobWorker } from "../../ports/jobs.js";
import { createJobQueue } from "./queue.js";
import { createJobWorker, type WorkerOptions } from "./worker.js";

const OWNER = "00000000-0000-4000-8000-0000000000a1";
const KIND = "test.work";

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function options(overrides: Partial<WorkerOptions> = {}): WorkerOptions {
  return {
    workerId: "worker-a",
    leaseMs: 5_000,
    pollMs: 20,
    concurrency: 2,
    handlerTimeoutMs: 5_000,
    drainMs: 200,
    ...overrides,
  };
}

/** Polls `read` until `done` holds or the deadline passes; returns the last value read. */
async function waitFor<T>(
  read: () => Promise<T>,
  done: (value: T) => boolean,
  timeoutMs = 2_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let value = await read();
  while (!done(value) && Date.now() < deadline) {
    await sleep(5);
    value = await read();
  }
  return value;
}

async function settled(store: JobStore, id: string, status: string): Promise<StoredJob | null> {
  return waitFor(
    () => store.find(OWNER, id),
    (job) => job?.status === status,
  );
}

describe("job worker", () => {
  const workers: JobWorker[] = [];

  afterEach(async () => {
    await Promise.all(workers.splice(0).map((worker) => worker.stop()));
  });

  function harness(
    overrides: Partial<WorkerOptions> = {},
    store: JobStore = createMemoryJobStore(),
  ) {
    const queue: JobQueue = createJobQueue({ store, clock: systemClock, ids: uuidGenerator });
    const worker = createJobWorker(options(overrides), {
      store,
      clock: systemClock,
      random: () => 0,
      logger: silentLogger,
    });
    workers.push(worker);
    return { store, queue, worker };
  }

  it("runs a registered handler and records its result", async () => {
    const { store, queue, worker } = harness();
    const job = await queue.enqueue(KIND, OWNER, { n: 1 });
    worker.register(KIND, () => Promise.resolve("ok"));
    worker.start();
    expect(await settled(store, job.id, "succeeded")).toMatchObject({
      status: "succeeded",
      resultRef: "ok",
      attempt: 1,
    });
  });

  it("retries a failed attempt and succeeds on the next one", async () => {
    const { store, queue, worker } = harness();
    const job = await queue.enqueue(KIND, OWNER, {});
    worker.register(KIND, (received) =>
      received.attempt === 1 ? Promise.reject(new Error("boom")) : Promise.resolve("ok"),
    );
    worker.start();
    expect(await settled(store, job.id, "succeeded")).toMatchObject({
      status: "succeeded",
      attempt: 2,
    });
  });

  it("fails terminally once the attempts run out", async () => {
    const { store, queue, worker } = harness();
    const job = await queue.enqueue(KIND, OWNER, {}, { maxAttempts: 1 });
    worker.register(KIND, () => Promise.reject(new Error("nope")));
    worker.start();
    expect(await settled(store, job.id, "failed")).toMatchObject({
      status: "failed",
      lastError: "nope",
      attempt: 1,
    });
  });

  it("stops a running job when its owner cancels it", async () => {
    const { store, queue, worker } = harness({ leaseMs: 150 });
    const job = await queue.enqueue(KIND, OWNER, {});
    worker.register(
      KIND,
      (_received, ctx) =>
        new Promise<string | null>((resolve) => {
          ctx.signal.addEventListener(
            "abort",
            () => {
              resolve(null);
            },
            { once: true },
          );
        }),
    );
    worker.start();
    await settled(store, job.id, "running");
    expect(await queue.cancel(OWNER, job.id)).toBe(true);
    expect(await settled(store, job.id, "cancelled")).toMatchObject({ status: "cancelled" });
  });

  it("times out a handler that ignores its signal and fails the job", async () => {
    const { store, queue, worker } = harness({ handlerTimeoutMs: 40 });
    const job = await queue.enqueue(KIND, OWNER, {}, { maxAttempts: 1 });
    worker.register(KIND, () => new Promise<string | null>(() => undefined));
    worker.start();
    expect(await settled(store, job.id, "failed")).toMatchObject({
      lastError: "handler timed out",
    });
  });

  it("caps a kind at its kindConcurrency", async () => {
    const { store, queue, worker } = harness({ concurrency: 4, kindConcurrency: { [KIND]: 1 } });
    const jobs = await Promise.all([1, 2, 3].map(() => queue.enqueue(KIND, OWNER, {})));
    let running = 0;
    let peak = 0;
    worker.register(KIND, async () => {
      running += 1;
      peak = Math.max(peak, running);
      await sleep(30);
      running -= 1;
      return null;
    });
    worker.start();
    const results = await Promise.all(jobs.map((job) => settled(store, job.id, "succeeded")));
    expect(results.map((job) => job?.status)).toEqual(["succeeded", "succeeded", "succeeded"]);
    expect(peak).toBe(1);
  });

  it("starts a job at once when the store notifies, without waiting for the poll", async () => {
    const { store, queue, worker } = harness({ pollMs: 60_000 });
    worker.register(KIND, () => Promise.resolve("woke"));
    worker.start();
    const job = await queue.enqueue(KIND, OWNER, {});
    expect(await settled(store, job.id, "succeeded")).toMatchObject({ status: "succeeded" });
  });

  it("stop releases a running job back to the queue without counting its attempt", async () => {
    const { store, queue, worker } = harness({ drainMs: 200 });
    const job = await queue.enqueue(KIND, OWNER, {});
    worker.register(KIND, () => new Promise<string | null>(() => undefined));
    worker.start();
    await settled(store, job.id, "running");
    await worker.stop();
    expect(await store.find(OWNER, job.id)).toMatchObject({ status: "queued", attempt: 0 });
  });

  it("keeps claiming after a failed claim", async () => {
    const memory = createMemoryJobStore();
    let failures = 1;
    const flaky: JobStore = {
      ...memory,
      claim: (request) => {
        if (failures > 0) {
          failures -= 1;
          return Promise.reject(new Error("db unavailable"));
        }
        return memory.claim(request);
      },
    };
    const { store, queue, worker } = harness({}, flaky);
    const job = await queue.enqueue(KIND, OWNER, {});
    worker.register(KIND, () => Promise.resolve("ok"));
    worker.start();
    expect(await settled(store, job.id, "succeeded")).toMatchObject({ status: "succeeded" });
    expect(failures).toBe(0);
  });

  it("does not settle a run whose lease was lost to another worker", async () => {
    const memory = createMemoryJobStore();
    let settles = 0;
    const contested: JobStore = {
      ...memory,
      heartbeat: () => Promise.resolve("lost"),
      settle: (lease, now, outcome) => {
        settles += 1;
        return memory.settle(lease, now, outcome);
      },
    };
    const { queue, worker } = harness({ leaseMs: 90 }, contested);
    let sawAbort = false;
    worker.register(
      KIND,
      (_received, ctx) =>
        new Promise<string | null>((resolve) => {
          ctx.signal.addEventListener(
            "abort",
            () => {
              sawAbort = true;
              resolve(null);
            },
            { once: true },
          );
        }),
    );
    await queue.enqueue(KIND, OWNER, {}, { maxAttempts: 1 });
    worker.start();
    await sleep(300);
    expect(sawAbort).toBe(true);
    expect(settles).toBe(0);
  });
});
