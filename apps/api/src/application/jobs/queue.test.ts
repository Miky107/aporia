/* eslint-disable max-lines-per-function -- the queue cases share one describe and one set of fixtures */
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { uuidGenerator } from "../../adapters/system/ids.js";
import { createMemoryJobStore } from "../../infrastructure/memory/job-store.js";
import type { JobStore } from "../../ports/job-store.js";
import type { Clock } from "../../ports/runtime.js";
import {
  createJobQueue,
  DEDUPE_KEY_MAX_LENGTH,
  JOB_MAX_ATTEMPTS,
  JOB_PAYLOAD_MAX_BYTES,
} from "./queue.js";

const NOW = new Date("2026-10-20T12:00:00.000Z");
const OWNER = "00000000-0000-4000-8000-0000000000a1";
const OTHER_OWNER = "00000000-0000-4000-8000-0000000000a2";
const KIND = "test.queue";
const clock: Clock = { now: () => NOW };

function setup() {
  const store = createMemoryJobStore();
  return { store, queue: createJobQueue({ store, clock, ids: uuidGenerator }) };
}

const claimOne = (store: JobStore) =>
  store.claim({ kinds: [KIND], workerId: "worker-a", now: NOW, leaseMs: 60_000, limit: 1 });

describe("job queue", () => {
  it("rejects an invalid kind", async () => {
    const { queue } = setup();
    await expect(queue.enqueue("Not Valid", OWNER, {})).rejects.toThrow(RangeError);
  });

  it("rejects a payload that JSON cannot carry", async () => {
    const { queue } = setup();
    await expect(queue.enqueue(KIND, OWNER, () => undefined)).rejects.toThrow(TypeError);
  });

  it("rejects a payload over the size limit", async () => {
    const { queue } = setup();
    await expect(queue.enqueue(KIND, OWNER, "x".repeat(JOB_PAYLOAD_MAX_BYTES))).rejects.toThrow(
      RangeError,
    );
  });

  it.each([0, JOB_MAX_ATTEMPTS + 1, 1.5])("rejects maxAttempts of %s", async (maxAttempts) => {
    const { queue } = setup();
    await expect(queue.enqueue(KIND, OWNER, {}, { maxAttempts })).rejects.toThrow(RangeError);
  });

  it("rejects an empty or over-long dedupe key", async () => {
    const { queue } = setup();
    await expect(queue.enqueue(KIND, OWNER, {}, { dedupeKey: "" })).rejects.toThrow(RangeError);
    const tooLong = "k".repeat(DEDUPE_KEY_MAX_LENGTH + 1);
    await expect(queue.enqueue(KIND, OWNER, {}, { dedupeKey: tooLong })).rejects.toThrow(
      RangeError,
    );
  });

  it("enqueues a queued job and returns its public view", async () => {
    const { queue } = setup();
    const job = await queue.enqueue(KIND, OWNER, { hello: "world" });
    expect(job).toEqual({
      id: expect.any(String) as string,
      kind: KIND,
      ownerId: OWNER,
      payload: { hello: "world" },
      attempt: 0,
      status: "queued",
      progress: null,
      resultRef: null,
    });
  });

  it("returns the open job for a repeated dedupe key", async () => {
    const { queue } = setup();
    const first = await queue.enqueue(KIND, OWNER, {}, { dedupeKey: "same" });
    const second = await queue.enqueue(KIND, OWNER, { changed: true }, { dedupeKey: "same" });
    expect(second.id).toBe(first.id);
  });

  it("returns a job only to its owner, and null for malformed or unknown ids", async () => {
    const { queue } = setup();
    const job = await queue.enqueue(KIND, OWNER, {});
    expect(await queue.get(OWNER, job.id)).toMatchObject({ id: job.id });
    expect(await queue.get(OTHER_OWNER, job.id)).toBeNull();
    expect(await queue.get(OWNER, "not-a-uuid")).toBeNull();
    expect(await queue.get(OWNER, randomUUID())).toBeNull();
  });

  it("cancels a queued job, and repeating the cancel still succeeds", async () => {
    const { queue } = setup();
    const job = await queue.enqueue(KIND, OWNER, {});
    expect(await queue.cancel(OWNER, job.id)).toBe(true);
    expect(await queue.cancel(OWNER, job.id)).toBe(true);
    expect(await queue.get(OWNER, job.id)).toMatchObject({ status: "cancelled" });
  });

  it("asks a running job to stop", async () => {
    const { store, queue } = setup();
    const job = await queue.enqueue(KIND, OWNER, {});
    await claimOne(store);
    expect(await queue.cancel(OWNER, job.id)).toBe(true);
    expect(await store.find(OWNER, job.id)).toMatchObject({
      status: "running",
      cancelRequested: true,
    });
  });

  it("reports false for a finished job, another owner's job, or a malformed id", async () => {
    const { store, queue } = setup();
    const job = await queue.enqueue(KIND, OWNER, {});
    await claimOne(store);
    await store.settle({ id: job.id, ownerId: OWNER, workerId: "worker-a" }, NOW, {
      kind: "succeeded",
      resultRef: null,
    });
    expect(await queue.cancel(OWNER, job.id)).toBe(false);
    const other = await queue.enqueue(KIND, OWNER, {});
    expect(await queue.cancel(OTHER_OWNER, other.id)).toBe(false);
    expect(await queue.cancel(OWNER, "not-a-uuid")).toBe(false);
  });
});
