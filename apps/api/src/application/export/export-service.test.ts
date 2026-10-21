import { describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { encodeCursor } from "../../domain/cursor.js";
import { createMemoryBlobStore } from "../../infrastructure/memory/blob-store.js";
import { createMemoryExportRepository } from "../../infrastructure/memory/export-repository.js";
import type { BlobStore } from "../../ports/blob-store.js";
import {
  EXPORT_FORMAT,
  EXPORT_JOB_KIND,
  type ExportJobPayload,
  type ExportSection,
} from "../../ports/export.js";
import type { ExportRepository } from "../../ports/export-repository.js";
import type { Job } from "../../ports/jobs.js";
import type { Logger } from "../../ports/observability.js";
import { createFakeJobQueue, type FakeJobQueue } from "../../test-support/fake-jobs.js";
import { collectBytes, entryNamed, parseNdjson, readZip } from "../../test-support/zip-reader.js";
import { oneChunk } from "./one-chunk.js";
import { type ExportService, createExportService } from "./export-service.js";
import { DOWNLOAD_TOKEN_TTL_MS } from "./export-token.js";
import { createSectionRegistry } from "./section-registry.js";

const OWNER = "learner-1";
const OTHER = "learner-2";
const START = "2026-10-20T12:00:00.000Z";
const DAY_MS = 24 * 60 * 60 * 1000;
const NOTES_NOTE = "Test notes only.";
const WRONG_TOKEN = "w".repeat(43);
const encoder = new TextEncoder();
const decoder = new TextDecoder();

interface FakeClock {
  now(): Date;
  advance(ms: number): void;
}

function fakeClock(): FakeClock {
  let current = new Date(START).getTime();
  return {
    now: () => new Date(current),
    advance: (ms) => {
      current += ms;
    },
  };
}

function recordsOf<T>(items: readonly T[]): AsyncIterable<T> {
  return {
    [Symbol.asyncIterator]: () => {
      const rest = [...items];
      return {
        next: () => {
          const value = rest.shift();
          return Promise.resolve(
            value === undefined
              ? { done: true as const, value: undefined }
              : { done: false as const, value },
          );
        },
      };
    },
  };
}

function failingRecords(): AsyncIterable<unknown> {
  return {
    [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(new Error("source unavailable")) }),
  };
}

const NOTES: ExportSection = {
  kind: "records",
  name: "notes",
  coverage: "partial",
  notes: NOTES_NOTE,
  records: () =>
    recordsOf([
      { seq: 1, text: "first" },
      { seq: 2, text: "second" },
    ]),
};

const ATTACHMENT: ExportSection = {
  kind: "file",
  name: "attachment.bin",
  coverage: "complete",
  bytes: () => oneChunk(() => encoder.encode("bytes")),
};

/** A file set: one archive entry per file, each streamed from its own chunks. */
const FILES: ExportSection = {
  kind: "files",
  name: "originals",
  coverage: "partial",
  files: () =>
    recordsOf([
      { key: "a1.bin", chunks: oneChunk(() => encoder.encode("alpha")) },
      { key: "b2.bin", chunks: oneChunk(() => encoder.encode("beta")) },
    ]),
};

interface LoggedLine {
  readonly fields: unknown;
  readonly message: string;
}

function recordingLogger(lines: LoggedLine[]): Logger {
  const noop = (): void => undefined;
  return {
    debug: noop,
    info: noop,
    warn: noop,
    error: (fields, message) => {
      lines.push({ fields, message });
    },
  };
}

interface Harness {
  readonly service: ExportService;
  readonly jobs: FakeJobQueue;
  readonly blobs: BlobStore;
  readonly clock: FakeClock;
  readonly exports: ExportRepository;
}

interface HarnessOptions {
  readonly sections?: readonly ExportSection[];
  readonly ttlMs?: number;
  readonly logger?: Logger;
}

/** The export service on memory adapters, a fake queue, a fake clock and a fixed list of sections. */
function harness(options: HarnessOptions = {}): Harness {
  const clock = fakeClock();
  const jobs = createFakeJobQueue();
  const blobs = createMemoryBlobStore();
  let counter = 0;
  const ids = {
    next: () => {
      counter += 1;
      return `export-${String(counter)}`;
    },
  };
  const exports = createMemoryExportRepository();
  const service = createExportService({
    exports,
    blobs,
    jobs,
    sections: createSectionRegistry(options.sections ?? [NOTES, ATTACHMENT]),
    clock,
    ids,
    logger: options.logger ?? silentLogger,
    ttlMs: options.ttlMs ?? DAY_MS,
  });
  return { service, jobs, blobs, clock, exports };
}

/** Runs the bundle handler the way the worker would, for the export's own owner and id. */
async function runBundle(
  h: Harness,
  ownerId: string,
  exportId: string,
  signal = new AbortController().signal,
): Promise<void> {
  const job: Job<ExportJobPayload> = {
    id: `job-${exportId}`,
    kind: EXPORT_JOB_KIND,
    ownerId,
    payload: { exportId },
    attempt: 1,
    status: "running",
    progress: null,
    resultRef: null,
  };
  await h.service.bundleHandler(job, { signal, progress: () => Promise.resolve() });
}

/** Requests, builds and reads one export. Returns its id and the single-use token a GET issued. */
async function readyExport(
  h: Harness,
  ownerId = OWNER,
): Promise<{ readonly id: string; readonly token: string }> {
  const requested = await h.service.requestExport(ownerId);
  await runBundle(h, ownerId, requested.id);
  const ready = await h.service.getExport(ownerId, requested.id);
  const token = ready?.download?.token;
  if (token === undefined) throw new Error("the ready export carries no download token");
  return { id: requested.id, token };
}

describe("export service: requests", () => {
  it("starts one bundle job and returns the open export to later requests", async () => {
    const h = harness();
    const first = await h.service.requestExport(OWNER);
    const second = await h.service.requestExport(OWNER);
    expect(second.id).toBe(first.id);
    expect(first.status).toBe("queued");
    expect(first).not.toHaveProperty("download");
    expect(h.jobs.enqueued).toHaveLength(1);
    expect(h.jobs.enqueued[0]).toMatchObject({
      kind: EXPORT_JOB_KIND,
      ownerId: OWNER,
      payload: { exportId: first.id },
    });
  });

  it("starts a new export once the previous one has finished", async () => {
    const h = harness();
    const first = await readyExport(h);
    const next = await h.service.requestExport(OWNER);
    expect(next.id).not.toBe(first.id);
    expect(h.jobs.enqueued).toHaveLength(2);
  });

  it("answers the owner's export only, and treats a foreign one as missing", async () => {
    const h = harness();
    const { id, token } = await readyExport(h);
    expect(await h.service.getExport(OTHER, id)).toBeUndefined();
    expect(await h.service.expireDue(OTHER, id)).toBe(false);
    expect((await h.service.download(OTHER, id, token)).kind).toBe("missing");
    expect((await h.service.download(OWNER, id, token)).kind).toBe("ready");
  });
});

describe("export service: bundle contents", () => {
  it("writes the registered sections, then the manifest, and reports their counts", async () => {
    const h = harness();
    const { id, token } = await readyExport(h);
    const outcome = await h.service.download(OWNER, id, token);
    if (outcome.kind !== "ready") throw new Error(`expected a ready download, got ${outcome.kind}`);
    const entries = readZip(await collectBytes(outcome.blob.chunks));

    expect(entries.map((entry) => entry.name)).toEqual([
      "notes.ndjson",
      "attachment.bin",
      "manifest.json",
    ]);
    expect(parseNdjson(entryNamed(entries, "notes.ndjson").data)).toEqual([
      { seq: 1, text: "first" },
      { seq: 2, text: "second" },
    ]);
    expect(decoder.decode(entryNamed(entries, "attachment.bin").data)).toBe("bytes");

    const manifest = JSON.parse(
      decoder.decode(entryNamed(entries, "manifest.json").data),
    ) as unknown;
    expect(manifest).toMatchObject({
      format: EXPORT_FORMAT,
      exportId: id,
      generatedAt: START,
      sections: [
        {
          name: "notes",
          file: "notes.ndjson",
          kind: "records",
          coverage: "partial",
          count: 2,
          notes: NOTES_NOTE,
        },
        {
          name: "attachment.bin",
          file: "attachment.bin",
          kind: "file",
          coverage: "complete",
          bytes: 5,
        },
      ],
    });
  });
});

describe("export service: file sets", () => {
  it("writes one archive entry per file of a file set, named by the set and the file key", async () => {
    const h = harness({ sections: [NOTES, FILES] });
    const { id, token } = await readyExport(h);
    const outcome = await h.service.download(OWNER, id, token);
    if (outcome.kind !== "ready") throw new Error(`expected a ready download, got ${outcome.kind}`);
    const entries = readZip(await collectBytes(outcome.blob.chunks));

    expect(entries.map((entry) => entry.name)).toEqual([
      "notes.ndjson",
      "originals-a1.bin",
      "originals-b2.bin",
      "manifest.json",
    ]);
    expect(decoder.decode(entryNamed(entries, "originals-a1.bin").data)).toBe("alpha");
    expect(decoder.decode(entryNamed(entries, "originals-b2.bin").data)).toBe("beta");

    const manifest = JSON.parse(
      decoder.decode(entryNamed(entries, "manifest.json").data),
    ) as unknown;
    expect(manifest).toMatchObject({
      sections: [
        { name: "notes", file: "notes.ndjson", kind: "records", count: 2 },
        {
          name: "originals",
          file: "originals-*",
          kind: "files",
          coverage: "partial",
          count: 2,
          bytes: 9,
        },
      ],
    });
  });
});

describe("export service: failed and aborted attempts", () => {
  it("records a failed section as failed without storing a partial bundle or its message", async () => {
    const lines: LoggedLine[] = [];
    const broken: ExportSection = {
      kind: "records",
      name: "broken",
      coverage: "partial",
      records: failingRecords,
    };
    const h = harness({ sections: [broken], logger: recordingLogger(lines) });
    const requested = await h.service.requestExport(OWNER);
    await runBundle(h, OWNER, requested.id);

    expect((await h.service.getExport(OWNER, requested.id))?.status).toBe("failed");
    expect(await h.blobs.open(`${requested.id}.zip`)).toBeUndefined();
    expect(lines).toEqual([
      { fields: { exportId: requested.id, code: "unknown" }, message: "export.failed" },
    ]);
  });

  it("rethrows an abort so the job runner settles the attempt, and leaves no object behind", async () => {
    const h = harness();
    const requested = await h.service.requestExport(OWNER);
    const controller = new AbortController();
    controller.abort(new Error("shutdown"));
    await expect(runBundle(h, OWNER, requested.id, controller.signal)).rejects.toThrow("shutdown");
    expect(await h.blobs.open(`${requested.id}.zip`)).toBeUndefined();
    expect((await h.service.getExport(OWNER, requested.id))?.status).toBe("running");
  });
});

describe("export service: download tokens", () => {
  it("streams a bundle once: a second use of the same token is gone", async () => {
    const h = harness();
    const { id, token } = await readyExport(h);
    expect((await h.service.download(OWNER, id, token)).kind).toBe("ready");
    expect((await h.service.download(OWNER, id, token)).kind).toBe("gone");
  });

  it("keeps only the newest token of an export", async () => {
    const h = harness();
    const { id, token: older } = await readyExport(h);
    const again = await h.service.getExport(OWNER, id);
    const newer = again?.download?.token;
    if (newer === undefined) throw new Error("expected a fresh token");
    expect((await h.service.download(OWNER, id, older)).kind).toBe("missing");
    expect((await h.service.download(OWNER, id, newer)).kind).toBe("ready");
  });

  it("accepts a token one millisecond before its five minutes end", async () => {
    const h = harness();
    const { id, token } = await readyExport(h);
    h.clock.advance(DOWNLOAD_TOKEN_TTL_MS - 1);
    expect((await h.service.download(OWNER, id, token)).kind).toBe("ready");
  });

  it("rejects a token at the instant its five minutes end", async () => {
    const h = harness();
    const { id, token } = await readyExport(h);
    h.clock.advance(DOWNLOAD_TOKEN_TTL_MS);
    expect((await h.service.download(OWNER, id, token)).kind).toBe("gone");
  });

  it("treats a wrong token as missing and keeps the real one usable", async () => {
    const h = harness();
    const { id, token } = await readyExport(h);
    expect((await h.service.download(OWNER, id, WRONG_TOKEN)).kind).toBe("missing");
    expect((await h.service.download(OWNER, id, token)).kind).toBe("ready");
  });

  it("does not let another learner's attempt consume the owner's token", async () => {
    const h = harness();
    const { id, token } = await readyExport(h);
    expect((await h.service.download(OTHER, id, token)).kind).toBe("missing");
    expect((await h.service.download(OWNER, id, token)).kind).toBe("ready");
  });
});

describe("export service: expiry", () => {
  it("expires the export and deletes its bundle once the retention period ends", async () => {
    const h = harness({ ttlMs: 1_000 });
    const exported = await readyExport(h);
    h.clock.advance(1_000);
    const expired = await h.service.getExport(OWNER, exported.id);
    expect(expired?.status).toBe("expired");
    expect(expired).not.toHaveProperty("download");
    expect(await h.blobs.open(`${exported.id}.zip`)).toBeUndefined();
    expect((await h.service.download(OWNER, exported.id, exported.token)).kind).toBe("gone");
  });

  it("reports the expiry once, because only the call that expires it returns true", async () => {
    const h = harness({ ttlMs: 1_000 });
    const { id } = await readyExport(h);
    h.clock.advance(1_000);
    expect(await h.service.expireDue(OWNER, id)).toBe(true);
    expect(await h.service.expireDue(OWNER, id)).toBe(false);
  });

  it("answers gone when the bundle object was lost before the download", async () => {
    const h = harness();
    const { id, token } = await readyExport(h);
    await h.blobs.delete(`${id}.zip`);
    expect((await h.service.download(OWNER, id, token)).kind).toBe("gone");
    expect((await h.service.getExport(OWNER, id))?.status).toBe("expired");
  });
});

/** A uuid for the seeded rows: listing cursors only accept uuid ids. */
function seededId(index: number): string {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

/** Seeds `count` failed exports, oldest first, one millisecond-visible second apart. */
async function failedExports(h: Harness, count: number, ownerId = OWNER): Promise<string[]> {
  const ids: string[] = [];
  for (let index = 0; index < count; index += 1) {
    h.clock.advance(1_000);
    const { record } = await h.exports.createOpen({
      ownerId,
      id: seededId(ids.length + 1),
      now: h.clock.now(),
    });
    await h.exports.markFailed(ownerId, record.id, h.clock.now());
    ids.push(record.id);
  }
  return ids;
}

describe("export service: listing", () => {
  it("lists the owner's exports newest first, and no item carries a download token", async () => {
    const h = harness();
    const first = await readyExport(h);
    h.clock.advance(1_000);
    const second = await h.service.requestExport(OWNER);
    const page = await h.service.listExports(OWNER);
    expect(page.items.map((item) => item.id)).toEqual([second.id, first.id]);
    expect(page.items[1]?.status).toBe("ready");
    expect(page.nextCursor).toBeNull();
    for (const item of page.items) expect(item).not.toHaveProperty("download");
  });

  it("pages by keyset cursor and reads every export exactly once", async () => {
    const h = harness();
    const seeded = await failedExports(h, 5);
    const first = await h.service.listExports(OWNER, { limit: 2 });
    expect(first.items.map((item) => item.id)).toEqual([seeded[4], seeded[3]]);
    expect(first.nextCursor).not.toBeNull();
    const second = await h.service.listExports(OWNER, { limit: 2, cursor: first.nextCursor });
    expect(second.items.map((item) => item.id)).toEqual([seeded[2], seeded[1]]);
    const last = await h.service.listExports(OWNER, { limit: 2, cursor: second.nextCursor });
    expect(last.items.map((item) => item.id)).toEqual([seeded[0]]);
    expect(last.nextCursor).toBeNull();
  });

  it("lists only the owner's exports", async () => {
    const h = harness();
    await failedExports(h, 2, OTHER);
    expect(await h.service.listExports(OWNER)).toEqual({ items: [], nextCursor: null });
    expect((await h.service.listExports(OTHER)).items).toHaveLength(2);
  });

  it("reads a listed export past its lifetime as expired, deletes its bundle, and leaves nothing to expire", async () => {
    const h = harness({ ttlMs: 1_000 });
    const { id } = await readyExport(h);
    h.clock.advance(1_000);
    const page = await h.service.listExports(OWNER);
    expect(page.items[0]?.status).toBe("expired");
    expect(page.items[0]).not.toHaveProperty("download");
    expect(await h.blobs.open(`${id}.zip`)).toBeUndefined();
    expect(await h.service.expireDue(OWNER, id)).toBe(false);
  });

  it("rejects a malformed cursor, a cursor naming a non-uuid id, and a limit above the maximum as invalid", async () => {
    const h = harness();
    await expect(h.service.listExports(OWNER, { cursor: "%%%" })).rejects.toMatchObject({
      kind: "invalid",
    });
    const nonUuid = encodeCursor({ createdAt: new Date(START), id: "not-a-uuid" });
    await expect(h.service.listExports(OWNER, { cursor: nonUuid })).rejects.toMatchObject({
      kind: "invalid",
    });
    await expect(h.service.listExports(OWNER, { limit: 201 })).rejects.toMatchObject({
      kind: "invalid",
    });
  });
});
