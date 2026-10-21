import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { BlobStore } from "../../ports/blob-store.js";
import type {
  EnqueueOptions,
  Job,
  JobContext,
  JobHandler,
  JobQueue,
  JobWorker,
} from "../../ports/jobs.js";
import type { Logger } from "../../ports/observability.js";
import type { MaterialsStore } from "../../ports/materials-store.js";
import { createMemoryBlobStore } from "../../infrastructure/memory/blob-store.js";
import { createMemoryMaterialsStore } from "../../infrastructure/memory/materials-store.js";
import { materialFixture } from "../../test-support/materials-store-contract.js";
import { RETENTION_JOB_OWNER_ID } from "../lifecycle/retention-policy.js";
import { oneChunk } from "../export/one-chunk.js";
import {
  bootstrapOrphanSweep,
  ORPHAN_SWEEP_BATCH,
  ORPHAN_SWEEP_JOB,
  type OrphanSweepDeps,
  registerOrphanSweep,
  runOrphanSweep,
} from "./orphan-sweep.js";

const NOW = new Date("2026-10-20T12:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;
const OLD = new Date(NOW.getTime() - 2 * DAY_MS);
const FRESH = new Date(NOW.getTime() - 60 * 1000);

interface Enqueued {
  readonly kind: string;
  readonly ownerId: string;
  readonly payload: unknown;
  readonly options: EnqueueOptions | undefined;
}

function recordingQueue(): { queue: JobQueue; enqueued: Enqueued[] } {
  const enqueued: Enqueued[] = [];
  const queue: JobQueue = {
    enqueue<P>(
      kind: string,
      ownerId: string,
      payload: P,
      options?: EnqueueOptions,
    ): Promise<Job<P>> {
      enqueued.push({ kind, ownerId, payload, options });
      return Promise.resolve({
        id: randomUUID(),
        kind,
        ownerId,
        payload,
        attempt: 0,
        status: "queued",
        progress: null,
        resultRef: null,
      });
    },
    get: () => Promise.resolve(null),
    cancel: () => Promise.resolve(false),
  };
  return { queue, enqueued };
}

const silentLogger: Logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

/** The memory blob store stamps real write times; the sweep reads them, so the test pins each object's age. */
function agedBlobs(inner: BlobStore, ages: ReadonlyMap<string, Date>): BlobStore {
  return {
    put: (key, chunks) => inner.put(key, chunks),
    open: (key) => inner.open(key),
    delete: (key) => inner.delete(key),
    async *list(prefix) {
      for await (const entry of inner.list(prefix)) {
        yield { key: entry.key, modifiedAt: ages.get(entry.key) ?? OLD };
      }
    },
  };
}

/** A one-chunk object body. The sweep reads only keys and ages, so the bytes are arbitrary. */
function bytesBody(): AsyncIterable<Uint8Array> {
  return oneChunk(() => new TextEncoder().encode("bytes"));
}

function harness(
  ages: Map<string, Date>,
  store: Pick<MaterialsStore, "keysWithRows"> = createMemoryMaterialsStore(),
) {
  const raw = createMemoryBlobStore();
  const { queue, enqueued } = recordingQueue();
  const deps: OrphanSweepDeps = {
    store,
    blobs: agedBlobs(raw, ages),
    jobs: queue,
    clock: { now: () => NOW },
    logger: silentLogger,
  };
  return { raw, ages, deps, enqueued };
}

async function deletesOldOrphansOnly(): Promise<void> {
  const store = createMemoryMaterialsStore();
  const owner = randomUUID();
  const referenced = `material-${randomUUID()}`;
  const orphan = `material-${randomUUID()}`;
  const fresh = `material-${randomUUID()}`;
  const exportKey = `export-${randomUUID()}`;
  await store.createOrFind(materialFixture(owner, { blobKey: referenced }));
  const h = harness(new Map([[fresh, FRESH]]), store);
  for (const key of [referenced, orphan, fresh, exportKey]) await h.raw.put(key, bytesBody());

  const report = await runOrphanSweep(h.deps);

  expect(report).toEqual({ scanned: 3, withinGrace: 1, referenced: 1, deleted: 1 });
  expect(await h.raw.open(orphan)).toBeUndefined();
  expect(await h.raw.open(referenced)).toBeDefined();
  expect(await h.raw.open(fresh)).toBeDefined();
  expect(await h.raw.open(exportKey)).toBeDefined();
}

async function schedulesTomorrowsRunFirst(): Promise<void> {
  const h = harness(new Map());

  await runOrphanSweep(h.deps);

  expect(h.enqueued).toHaveLength(1);
  expect(h.enqueued[0]).toMatchObject({
    kind: ORPHAN_SWEEP_JOB,
    ownerId: RETENTION_JOB_OWNER_ID,
    payload: { scheduledFor: "2026-10-21" },
    options: {
      runAt: new Date("2026-10-21T00:00:00.000Z"),
      dedupeKey: "materials.orphan-sweep:2026-10-21",
    },
  });
}

async function deletesEveryOrphanAcrossBatches(): Promise<void> {
  const lookups: number[] = [];
  const store: Pick<MaterialsStore, "keysWithRows"> = {
    keysWithRows: (keys) => {
      lookups.push(keys.length);
      return Promise.resolve(new Set());
    },
  };
  const h = harness(new Map(), store);
  const total = ORPHAN_SWEEP_BATCH * 2 + 50;
  for (let index = 0; index < total; index += 1)
    await h.raw.put(`material-${randomUUID()}`, bytesBody());

  const report = await runOrphanSweep(h.deps);

  expect(lookups).toEqual([ORPHAN_SWEEP_BATCH, ORPHAN_SWEEP_BATCH, 50]);
  expect(report.deleted).toBe(total);
  const left: string[] = [];
  for await (const entry of h.raw.list("material-")) left.push(entry.key);
  expect(left).toEqual([]);
}

async function skipsLookupInsideGrace(): Promise<void> {
  const lookups: number[] = [];
  const store: Pick<MaterialsStore, "keysWithRows"> = {
    keysWithRows: (keys) => {
      lookups.push(keys.length);
      return Promise.resolve(new Set());
    },
  };
  const fresh = `material-${randomUUID()}`;
  const h = harness(new Map([[fresh, FRESH]]), store);
  await h.raw.put(fresh, bytesBody());

  const report = await runOrphanSweep(h.deps);

  expect(lookups).toEqual([]);
  expect(report).toEqual({ scanned: 1, withinGrace: 1, referenced: 0, deleted: 0 });
}

async function runsRegisteredHandlerAndReschedules(): Promise<void> {
  const handlers = new Map<string, JobHandler>();
  const worker: JobWorker = {
    register: <P>(kind: string, handler: JobHandler<P>) => {
      handlers.set(kind, handler as JobHandler);
    },
    start: () => undefined,
    stop: () => Promise.resolve(),
  };
  const h = harness(new Map());
  registerOrphanSweep(worker, h.deps);
  const handler = handlers.get(ORPHAN_SWEEP_JOB);
  if (handler === undefined) throw new Error("orphan sweep handler was not registered");
  const job: Job = {
    id: randomUUID(),
    kind: ORPHAN_SWEEP_JOB,
    ownerId: RETENTION_JOB_OWNER_ID,
    payload: { scheduledFor: "2026-10-20" },
    attempt: 1,
    status: "running",
    progress: null,
    resultRef: null,
  };
  const ctx: JobContext = {
    signal: new AbortController().signal,
    progress: () => Promise.resolve(),
  };

  expect(await handler(job, ctx)).toBeNull();
  expect(h.enqueued.map((entry) => entry.options?.dedupeKey)).toEqual([
    "materials.orphan-sweep:2026-10-21",
  ]);
}

async function bootstrapQueuesTheSameDedupeKey(): Promise<void> {
  const h = harness(new Map());

  await bootstrapOrphanSweep(h.deps);

  expect(h.enqueued).toHaveLength(1);
  expect(h.enqueued[0]?.options).toMatchObject({ dedupeKey: "materials.orphan-sweep:2026-10-21" });
}

describe("materials orphan sweep", () => {
  it(
    "deletes old material blobs that have no row, and keeps old ones with a row, fresh ones and other kinds of object",
    deletesOldOrphansOnly,
  );
  it(
    "schedules tomorrow's run first, under the system owner and the day's dedupe key",
    schedulesTomorrowsRunFirst,
  );
  it(
    "looks up keys in batches and deletes every old orphan across them",
    deletesEveryOrphanAcrossBatches,
  );
  it("does not look up keys when every blob is inside the grace period", skipsLookupInsideGrace);
  it(
    "registers the handler under its kind, and running it sweeps and reschedules",
    runsRegisteredHandlerAndReschedules,
  );
  it(
    "bootstrap queues the next run under the same dedupe key the chain uses",
    bootstrapQueuesTheSameDedupeKey,
  );
});
