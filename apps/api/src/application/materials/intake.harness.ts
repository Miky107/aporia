import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach } from "vitest";
import { createBlobCipher } from "../../infrastructure/crypto/blob-cipher.js";
import { buildKeyring } from "../../infrastructure/crypto/keyring.js";
import { createMemoryBlobStore } from "../../infrastructure/memory/blob-store.js";
import type { EnqueueOptions, Job, JobQueue } from "../../ports/jobs.js";
import type { MaterialRecord, MaterialsStore } from "../../ports/materials-store.js";
import type { MaterialUpload } from "../../ports/materials.js";
import type { Counter, MetricLabels } from "../../ports/metrics.js";
import type { UrlPolicy } from "../../ports/url-policy.js";
import { MaterialRejected } from "./errors.js";
import {
  createMaterialsIntake,
  materialBlobKey,
  type MaterialsIntake,
  type MaterialsIntakeDeps,
  type RepositoryCloner,
} from "./intake.js";
import { originalAad } from "./originals.js";

export const MIB = 1024 * 1024;
export const REPO_URL = "https://example.com/acme/repo.git";

export const allowAll: UrlPolicy = { violations: () => Promise.resolve([]) };
export const blockAll: UrlPolicy = { violations: () => Promise.resolve(["private network"]) };

let scratch: string;

export const scratchDir = (): string => scratch;

beforeEach(async () => {
  scratch = await mkdtemp(join(tmpdir(), "intake-test-"));
});

afterEach(async () => {
  await rm(scratch, { recursive: true, force: true });
});

export const enc = (text: string): Uint8Array => new TextEncoder().encode(text);

export interface Stream {
  readonly body: AsyncIterable<Uint8Array>;
  closed(): boolean;
}

/** An in-memory body that records whether the consumer closed it early. */
export function streamOf(...parts: Uint8Array[]): Stream {
  let closed = false;
  const body: AsyncIterable<Uint8Array> = {
    [Symbol.asyncIterator]: () => {
      let index = 0;
      return {
        next: () => {
          const value = parts[index];
          index += 1;
          const step: IteratorResult<Uint8Array> =
            value === undefined ? { done: true, value: undefined } : { done: false, value };
          return Promise.resolve(step);
        },
        return: () => {
          closed = true;
          return Promise.resolve({ done: true, value: undefined });
        },
      };
    },
  };
  return { body, closed: () => closed };
}

export function upload(filename: string | undefined, text: string): MaterialUpload {
  return { filename, contentType: undefined, body: streamOf(enc(text)).body };
}

export async function bytesOf(chunks: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const parts: Uint8Array[] = [];
  for await (const chunk of chunks) parts.push(chunk);
  return Buffer.concat(parts);
}

/** The plaintext original. The stored object is sealed under the owner and material AAD, so it opens only for them. */
export async function storedBytes(
  h: Harness,
  ownerId: string,
  materialId: string,
): Promise<Buffer | undefined> {
  const stored = await h.blobs.open(materialBlobKey(materialId));
  if (stored === undefined) return undefined;
  return bytesOf(h.originals.open(originalAad(ownerId, materialId), stored.chunks));
}

export async function storedText(
  h: Harness,
  ownerId: string,
  materialId: string,
): Promise<string | undefined> {
  return (await storedBytes(h, ownerId, materialId))?.toString("utf8");
}

export async function errorOf(run: () => Promise<unknown>): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  throw new Error("expected a rejection");
}

export async function rejectionOf(run: () => Promise<unknown>): Promise<MaterialRejected> {
  const error = await errorOf(run);
  if (error instanceof MaterialRejected) return error;
  throw error;
}

/** Store that keeps rows in memory and enforces owner scope on every read and delete. */
export function fakeStore(): {
  store: MaterialsStore;
  rows: Map<string, MaterialRecord>;
  listLimits: number[];
} {
  const rows = new Map<string, MaterialRecord>();
  const listLimits: number[] = [];
  const unused = (name: string) => () => Promise.reject(new Error(`${name} is not used by intake`));
  const visible = (ownerId: string, materialId: string): MaterialRecord | undefined => {
    const row = rows.get(materialId);
    return row?.ownerId === ownerId ? row : undefined;
  };
  const store: MaterialsStore = {
    createOrFind: (record) => {
      const twin = [...rows.values()].find(
        (row) => row.ownerId === record.ownerId && row.sha256 === record.sha256,
      );
      if (twin !== undefined) return Promise.resolve({ created: false, material: twin });
      const row: MaterialRecord = {
        ...record,
        status: "queued",
        failureCode: null,
        chunkCount: 0,
        summary: null,
        outline: [],
      };
      rows.set(row.id, row);
      return Promise.resolve({ created: true, material: row });
    },
    get: (ownerId, materialId) => Promise.resolve(visible(ownerId, materialId)),
    list: (ownerId, limit) => {
      listLimits.push(limit);
      return Promise.resolve(
        [...rows.values()].filter((row) => row.ownerId === ownerId).slice(0, limit),
      );
    },
    remove: (ownerId, materialId) => {
      const row = visible(ownerId, materialId);
      if (row !== undefined) rows.delete(materialId);
      return Promise.resolve(row);
    },
    markProcessing: unused("markProcessing"),
    complete: unused("complete"),
    fail: unused("fail"),
    ftsSearch: unused("ftsSearch"),
    embeddedChunks: unused("embeddedChunks"),
    eraseOwner: unused("eraseOwner"),
    keysWithRows: unused("keysWithRows"),
  };
  return { store, rows, listLimits };
}

export interface Enqueued {
  readonly kind: string;
  readonly ownerId: string;
  readonly payload: unknown;
  readonly dedupeKey: string | undefined;
}

export function fakeJobs(failing: boolean): { queue: JobQueue; enqueued: Enqueued[] } {
  const enqueued: Enqueued[] = [];
  const queue: JobQueue = {
    enqueue: <P>(kind: string, ownerId: string, payload: P, options?: EnqueueOptions) => {
      if (failing) return Promise.reject(new Error("queue down"));
      enqueued.push({ kind, ownerId, payload, dedupeKey: options?.dedupeKey });
      const job: Job<P> = {
        id: `job-${String(enqueued.length)}`,
        kind,
        ownerId,
        payload,
        attempt: 0,
        status: "queued",
        progress: null,
        resultRef: null,
      };
      return Promise.resolve(job);
    },
    get: () => Promise.resolve(null),
    cancel: () => Promise.resolve(false),
  };
  return { queue, enqueued };
}

export type Populate = (root: string) => Promise<void>;

export async function writeTree(
  root: string,
  files: Record<string, string | Uint8Array>,
): Promise<void> {
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
}

export interface CloneCall {
  readonly url: string;
  readonly ref?: string;
  readonly destination: string;
}

/** Fake clone: records each request and fills the destination with whatever `populate` writes. */
export function cloner(populate: Populate, calls: CloneCall[] = []): RepositoryCloner {
  return {
    clone: async (request) => {
      calls.push(request);
      await populate(request.destination);
    },
  };
}

export interface HarnessOptions {
  readonly urls?: MaterialsIntakeDeps["urls"];
  readonly git?: RepositoryCloner;
  readonly policy?: UrlPolicy;
  readonly queueFails?: boolean;
}

export interface Harness {
  readonly intake: MaterialsIntake;
  readonly blobs: ReturnType<typeof createMemoryBlobStore>;
  readonly originals: ReturnType<typeof createBlobCipher>;
  readonly rows: Map<string, MaterialRecord>;
  readonly listLimits: number[];
  readonly enqueued: Enqueued[];
  readonly metrics: MetricLabels[];
}

export function harness(options: HarnessOptions = {}): Harness {
  const { store, rows, listLimits } = fakeStore();
  const { queue, enqueued } = fakeJobs(options.queueFails ?? false);
  const blobs = createMemoryBlobStore();
  const originals = createBlobCipher(buildKeyring(new Map([["k1", Buffer.alloc(32, 7)]]), "k1"));
  const metrics: MetricLabels[] = [];
  const materialUploads: Counter = {
    inc: (labels) => {
      metrics.push(labels);
    },
  };
  let counter = 0;
  const deps: MaterialsIntakeDeps = {
    store,
    blobs,
    jobs: queue,
    urls: options.urls ?? { fetch: () => Promise.reject(new Error("unexpected fetch")) },
    policy: options.policy ?? allowAll,
    git: options.git ?? cloner(() => Promise.reject(new Error("unexpected clone"))),
    ids: {
      next: () => {
        counter += 1;
        return `m${String(counter)}`;
      },
    },
    clock: { now: () => new Date("2026-10-20T10:00:00.000Z") },
    metrics: { materialUploads },
    scratchRoot: scratch,
    originals,
  };
  const intake: MaterialsIntake = createMaterialsIntake(deps);
  return { intake, blobs, originals, rows, listLimits, enqueued, metrics };
}
