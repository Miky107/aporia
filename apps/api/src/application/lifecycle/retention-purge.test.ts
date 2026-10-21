import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import type { BlobStore } from "../../ports/blob-store.js";
import type { ExportRepository } from "../../ports/export-repository.js";
import type { Job, JobQueue, JobWorker, EnqueueOptions, JobHandler } from "../../ports/jobs.js";
import type { LogFields, Logger } from "../../ports/observability.js";
import type { ExpiredExportRef, RetentionStore } from "../../ports/retention.js";
import { createMemoryBlobStore } from "../../infrastructure/memory/blob-store.js";
import { createMemoryExportRepository } from "../../infrastructure/memory/export-repository.js";
import {
  registerRetentionPurge,
  RETENTION_PURGE_JOB,
  type RetentionPurgeDeps,
  runRetentionPurge,
} from "./retention-purge.js";
import {
  AI_INVOCATION_METADATA_TTL_MS,
  IDLE_RATE_LIMIT_BUCKET_MS,
  RETENTION_JOB_OWNER_ID,
} from "./retention-policy.js";

const NOW = new Date("2026-10-20T15:30:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;

interface Enqueued {
  readonly kind: string;
  readonly ownerId: string;
  readonly payload: unknown;
  readonly options: EnqueueOptions | undefined;
}

interface ReadyExport {
  readonly id: string;
  readonly ownerId: string;
  readonly key: string;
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

function scriptedStore(expired: readonly ExpiredExportRef[] = []): {
  store: RetentionStore;
  calls: { invocationCutoffs: Date[]; bucketCutoffs: number[]; listLimits: number[] };
} {
  const calls = {
    invocationCutoffs: [] as Date[],
    bucketCutoffs: [] as number[],
    listLimits: [] as number[],
  };
  const store: RetentionStore = {
    purgeAiInvocationsBefore(cutoff) {
      calls.invocationCutoffs.push(cutoff);
      return Promise.resolve(3);
    },
    listExpiredExports(_now, limit) {
      calls.listLimits.push(limit);
      return Promise.resolve(expired);
    },
    pruneRateLimitBuckets(cutoffMs) {
      calls.bucketCutoffs.push(cutoffMs);
      return Promise.resolve(2);
    },
  };
  return { store, calls };
}

function silentLogger(): Logger & { warnings: LogFields[] } {
  const warnings: LogFields[] = [];
  return {
    warnings,
    debug() {},
    info() {},
    warn(fields) {
      warnings.push(fields);
    },
    error() {},
  };
}

function depsWith(overrides: Partial<RetentionPurgeDeps> & Pick<RetentionPurgeDeps, "store">): {
  deps: RetentionPurgeDeps;
  enqueued: Enqueued[];
  blobs: BlobStore;
} {
  const { queue, enqueued } = recordingQueue();
  const blobs = createMemoryBlobStore();
  const deps: RetentionPurgeDeps = {
    exports: createMemoryExportRepository(),
    blobs,
    jobs: queue,
    clock: { now: () => NOW },
    logger: silentLogger(),
    ...overrides,
  };
  return { deps, enqueued, blobs };
}

/** A ready export whose window closed at `expiresAt`. Its blob key uses the single-segment form the sweep expects. */
async function readyExport(exports: ExportRepository, expiresAt: Date): Promise<ReadyExport> {
  const ownerId = randomUUID();
  const { record } = await exports.createOpen({ ownerId, id: randomUUID(), now: NOW });
  const key = `export-${record.id}.zip`;
  await exports.markReady(ownerId, record.id, {
    blobKey: key,
    sizeBytes: 3,
    sha256: "a".repeat(64),
    completedAt: new Date(expiresAt.getTime() - 7 * DAY_MS),
    expiresAt,
  });
  return { id: record.id, ownerId, key };
}

describe("retention purge: scheduling", () => {
  it("queues tomorrow's run under a dedupe key for that UTC day", async () => {
    const { store } = scriptedStore();
    const { deps, enqueued } = depsWith({ store });

    await runRetentionPurge(deps);

    expect(enqueued).toHaveLength(1);
    expect(enqueued[0]).toMatchObject({
      kind: RETENTION_PURGE_JOB,
      ownerId: RETENTION_JOB_OWNER_ID,
      payload: { scheduledFor: "2026-10-21" },
      options: {
        runAt: new Date("2026-10-21T00:00:00.000Z"),
        dedupeKey: "retention.purge:2026-10-21",
      },
    });
  });

  it("schedules the next run before doing the work, so a failed purge still leaves tomorrow queued", async () => {
    const { store } = scriptedStore();
    const failing: RetentionStore = {
      ...store,
      purgeAiInvocationsBefore: () => Promise.reject(new Error("database unavailable")),
    };
    const { deps, enqueued } = depsWith({ store: failing });

    await expect(runRetentionPurge(deps)).rejects.toThrow("database unavailable");
    expect(enqueued.map((job) => job.options?.dedupeKey)).toEqual(["retention.purge:2026-10-21"]);
  });
});

describe("retention purge: metadata and buckets", () => {
  it("purges invocations older than 180 days and prunes buckets idle for a day", async () => {
    const { store, calls } = scriptedStore();
    const { deps } = depsWith({ store });

    const report = await runRetentionPurge(deps);

    expect(calls.invocationCutoffs).toEqual([new Date(NOW.getTime() - 180 * DAY_MS)]);
    expect(AI_INVOCATION_METADATA_TTL_MS).toBe(180 * DAY_MS);
    expect(calls.bucketCutoffs).toEqual([NOW.getTime() - IDLE_RATE_LIMIT_BUCKET_MS]);
    expect(report).toEqual({
      invocationsDeleted: 3,
      bucketsPruned: 2,
      exportsExpired: 0,
      exportFailures: 0,
    });
  });
});

describe("retention purge: export sweep", () => {
  it("expires a due export, deletes its blob, and leaves an export still in date untouched", async () => {
    const exports = createMemoryExportRepository();
    const due = await readyExport(exports, new Date(NOW.getTime() - DAY_MS));
    const live = await readyExport(exports, new Date(NOW.getTime() + DAY_MS));
    const { store } = scriptedStore([{ exportId: due.id, ownerId: due.ownerId, blobKey: due.key }]);
    const { deps, blobs } = depsWith({ store, exports });
    await blobs.put(due.key, Readable.from([new Uint8Array([1, 2, 3])]));
    await blobs.put(live.key, Readable.from([new Uint8Array([1, 2, 3])]));

    const report = await runRetentionPurge(deps);

    expect(report.exportsExpired).toBe(1);
    expect(await blobs.open(due.key)).toBeUndefined();
    expect((await exports.findById(due.ownerId, due.id))?.status).toBe("expired");
    expect(await blobs.open(live.key)).toBeDefined();
    expect((await exports.findById(live.ownerId, live.id))?.status).toBe("ready");
  });

  it("keeps a failing export ready, logs its id, and stops the sweep when a pass expires nothing", async () => {
    const exports = createMemoryExportRepository();
    const failing = await readyExport(exports, new Date(NOW.getTime() - DAY_MS));
    const brokenBlobs: BlobStore = {
      put: () => Promise.reject(new Error("unused in this test")),
      open: () => Promise.resolve(undefined),
      delete: () => Promise.reject(new Error("object store unavailable")),
      list: () => Readable.from([]),
    };
    const { store, calls } = scriptedStore([
      { exportId: failing.id, ownerId: failing.ownerId, blobKey: failing.key },
    ]);
    const logger = silentLogger();
    const { deps } = depsWith({ store, exports, blobs: brokenBlobs, logger });

    const report = await runRetentionPurge(deps);

    expect(report.exportsExpired).toBe(0);
    expect(report.exportFailures).toBe(1);
    expect(calls.listLimits).toHaveLength(1);
    expect((await exports.findById(failing.ownerId, failing.id))?.status).toBe("ready");
    expect(logger.warnings).toEqual([{ exportId: failing.id, error: "object store unavailable" }]);
  });
});

describe("retention purge: handler", () => {
  it("registers one handler under the purge kind that runs the purge", async () => {
    const { store, calls } = scriptedStore();
    const { deps } = depsWith({ store });
    const handlers = new Map<string, JobHandler>();
    const worker: JobWorker = {
      register(kind, handler) {
        handlers.set(kind, handler as JobHandler);
      },
      start() {},
      stop: () => Promise.resolve(),
    };

    registerRetentionPurge(worker, deps);
    const handler = handlers.get(RETENTION_PURGE_JOB);
    expect(handler).toBeDefined();
    const job: Job = {
      id: randomUUID(),
      kind: RETENTION_PURGE_JOB,
      ownerId: RETENTION_JOB_OWNER_ID,
      payload: { scheduledFor: "2026-10-20" },
      attempt: 1,
      status: "running",
      progress: null,
      resultRef: null,
    };
    const result = await handler?.(job, {
      signal: new AbortController().signal,
      progress: async () => {},
    });

    expect(result).toBeNull();
    expect(calls.invocationCutoffs).toHaveLength(1);
  });
});
