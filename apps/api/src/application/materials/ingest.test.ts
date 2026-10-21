import { describe, expect, it } from "vitest";
import { createMemoryMetrics, type MemoryMetrics } from "../../adapters/metrics/memory.js";
import {
  DECLARED_COUNTERS,
  DECLARED_HISTOGRAMS,
  declareAporiaMetrics,
} from "../../adapters/metrics/registry.js";
import type { BlobReadable, BlobStore } from "../../ports/blob-store.js";
import {
  ParseError,
  type DocumentParser,
  type ParseInput,
  type ParsedBlock,
  type ParsedDocument,
} from "../../ports/document-parser.js";
import type { ErasureStore } from "../../ports/erasure-store.js";
import { EmbeddingUnavailable, type EmbeddingModel } from "../../ports/embedding.js";
import type { Job, JobContext } from "../../ports/jobs.js";
import type {
  CompleteMaterialInput,
  MaterialRecord,
  MaterialsStore,
} from "../../ports/materials-store.js";
import type { MaterialKind, MaterialOutliner } from "../../ports/materials.js";
import { INGEST_EMBED_BATCH, MATERIAL_MAX_BYTES } from "./limits.js";
import { createHeadingOutliner } from "./outliner.js";
import {
  createIngestHandler,
  type ChunkDraft,
  type IngestDeps,
  type IngestPayload,
} from "./ingest.js";
import { originalAad, OriginalUnreadable, type OriginalCipher } from "./originals.js";
import { openVector, type SealCipher } from "./vectors.js";

const OWNER = "00000000-0000-4000-8000-0000000000a1";
const OTHER = "00000000-0000-4000-8000-0000000000b2";
const MATERIAL = "00000000-0000-4000-8000-0000000000c3";
const BLOB = "blob-1";
const DIMENSIONS = 4;
const MODEL = "fake-embed-1";

const encoder = new TextEncoder();

function record(overrides: Partial<MaterialRecord> = {}): MaterialRecord {
  return {
    id: MATERIAL,
    ownerId: OWNER,
    title: "Notes",
    kind: "markdown",
    origin: "upload",
    originUrl: null,
    mime: "text/markdown",
    sizeBytes: 10,
    sha256: "a".repeat(64),
    blobKey: BLOB,
    status: "queued",
    failureCode: null,
    chunkCount: 0,
    summary: null,
    outline: [],
    createdAt: "2026-10-20T00:00:00.000Z",
    ...overrides,
  };
}

/** Blocks are separated by blank lines; a line starting with hashes is a heading. */
function toBlocks(text: string): ParsedBlock[] {
  return text
    .split(/\n\s*\n/u)
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .map((part): ParsedBlock => {
      const heading = /^(#{1,6})\s+(.*)$/u.exec(part);
      if (heading === null) return { kind: "paragraph", text: part };
      return { kind: "heading", text: heading[2] ?? "", level: heading[1]?.length ?? 1 };
    });
}

function parseText({ bytes }: ParseInput): Promise<ParsedDocument> {
  const text = new TextDecoder().decode(bytes);
  if (text.includes("%%corrupt"))
    return Promise.reject(new ParseError("corrupt-file", "bytes are not a document"));
  return Promise.resolve({ kind: "markdown", blocks: toBlocks(text), parserVersion: "test-1" });
}

function parsersFor(parse: DocumentParser["parse"]): Record<MaterialKind, DocumentParser> {
  const make = (kind: MaterialKind): DocumentParser => ({ kind, parse });
  return {
    pdf: make("pdf"),
    html: make("html"),
    markdown: make("markdown"),
    text: make("text"),
    code: make("code"),
  };
}

/** One chunk per non-heading block. The real chunker is another module; this keeps the handler's inputs obvious. */
function chunkDocument(document: ParsedDocument): ChunkDraft[] {
  return document.blocks
    .filter((block) => block.kind !== "heading")
    .map((block) => ({ sectionPath: [], kind: block.kind, page: null, content: block.text }));
}

function vectorFor(text: string): Float32Array {
  return Float32Array.from([text.length, 1, 0, 0]);
}

interface FakeEmbedder extends EmbeddingModel {
  readonly batches: number[];
  failure: Error | undefined;
}

function fakeEmbedder(): FakeEmbedder {
  const embedder: FakeEmbedder = {
    model: MODEL,
    dimensions: DIMENSIONS,
    batches: [],
    failure: undefined,
    embed: (inputs) => {
      embedder.batches.push(inputs.length);
      if (embedder.failure !== undefined) return Promise.reject(embedder.failure);
      return Promise.resolve(inputs.map(vectorFor));
    },
  };
  return embedder;
}

interface FakeCipher extends SealCipher {
  failure: Error | undefined;
}

/** Reversible stand-in for the field cipher: the learner id is bound into the ciphertext, as with the real key. */
function fakeCipher(): FakeCipher {
  const cipher: FakeCipher = {
    failure: undefined,
    encrypt: (learnerId, plaintext) => {
      if (cipher.failure !== undefined) return Promise.reject(cipher.failure);
      const ciphertext = Buffer.from(`${learnerId}|${plaintext}`).toString("base64");
      return Promise.resolve({ keyVersion: 1, ciphertext });
    },
    decrypt: (learnerId, field) => {
      const [owner, ...rest] = Buffer.from(field.ciphertext, "base64").toString("utf8").split("|");
      if (owner !== learnerId) return Promise.reject(new Error("wrong learner"));
      return Promise.resolve(rest.join("|"));
    },
  };
  return cipher;
}

interface StoreFake extends Pick<MaterialsStore, "markProcessing" | "get" | "complete" | "fail"> {
  readonly rows: Map<string, MaterialRecord>;
  completed: CompleteMaterialInput | undefined;
}

function storeFake(...records: MaterialRecord[]): StoreFake {
  const rows = new Map(records.map((row) => [row.id, row] as const));
  const scoped = (ownerId: string, id: string): MaterialRecord | undefined => {
    const row = rows.get(id);
    return row?.ownerId === ownerId ? row : undefined;
  };
  const patch = (id: string, changes: Partial<MaterialRecord>): void => {
    const row = rows.get(id);
    if (row !== undefined) rows.set(id, { ...row, ...changes });
  };
  const store: StoreFake = {
    rows,
    completed: undefined,
    markProcessing: (ownerId, id) => {
      const row = scoped(ownerId, id);
      if (row?.status !== "queued") return Promise.resolve(false);
      patch(id, { status: "processing" });
      return Promise.resolve(true);
    },
    get: (ownerId, id) => Promise.resolve(scoped(ownerId, id)),
    complete: (ownerId, id, input) => {
      patch(id, {
        status: "ready",
        summary: input.summary,
        outline: input.outline,
        chunkCount: input.chunks.length,
      });
      store.completed = input;
      return Promise.resolve();
    },
    fail: (_ownerId, id, failureCode) => {
      patch(id, { status: "failed", failureCode });
      return Promise.resolve();
    },
  };
  return store;
}

async function* once(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  await Promise.resolve();
  yield bytes;
}

interface StoredBlob {
  readonly sizeBytes: number;
  readonly bytes: Uint8Array;
}

interface BlobsFake extends Pick<BlobStore, "open"> {
  readonly objects: Map<string, StoredBlob>;
}

/** Each open returns a fresh stream, as a real blob store does, so a retried attempt can read the object again. */
function blobFake(): BlobsFake {
  const objects = new Map<string, StoredBlob>();
  const open = (key: string): Promise<BlobReadable | undefined> => {
    const blob = objects.get(key);
    if (blob === undefined) return Promise.resolve(undefined);
    return Promise.resolve({ sizeBytes: blob.sizeBytes, chunks: once(blob.bytes) });
  };
  return { objects, open };
}

const SEAL_OVERHEAD = 256;
const decoder = new TextDecoder();

/** The bytes a sealed original starts with in these tests: its associated data, then a newline. */
function headerFor(aad: Uint8Array): Uint8Array {
  return encoder.encode(`${decoder.decode(aad)}\n`);
}

async function* withHeader(
  header: Uint8Array,
  body: AsyncIterable<Uint8Array>,
): AsyncGenerator<Uint8Array> {
  yield header;
  yield* body;
}

async function* checkedBody(
  header: Uint8Array,
  sealed: AsyncIterable<Uint8Array>,
): AsyncGenerator<Uint8Array> {
  const parts: Uint8Array[] = [];
  for await (const part of sealed) parts.push(part);
  const all = Buffer.concat(parts);
  // Stands in for authentication: a blob sealed under other associated data does not open.
  if (!all.subarray(0, header.byteLength).equals(header)) throw new OriginalUnreadable();
  yield all.subarray(header.byteLength);
}

/** Stands in for the AES-GCM stream: the associated data is written before the plaintext and checked on open. */
const originals: OriginalCipher = {
  sealedLength: (plaintextBytes) => plaintextBytes + SEAL_OVERHEAD,
  seal: (aad, plaintext) => withHeader(headerFor(aad), plaintext),
  open: (aad, sealed) => checkedBody(headerFor(aad), sealed),
};

function sealedFixture(text: string, aad: Uint8Array = originalAad(OWNER, MATERIAL)): Uint8Array {
  return Buffer.concat([headerFor(aad), encoder.encode(text)]);
}

interface ErasuresFake extends Pick<ErasureStore, "hasPendingAccountErasure"> {
  readonly pendingOwners: Set<string>;
}

function erasuresFake(): ErasuresFake {
  const pendingOwners = new Set<string>();
  return {
    pendingOwners,
    hasPendingAccountErasure: (userId) => Promise.resolve(pendingOwners.has(userId)),
  };
}

function putText(blobs: BlobsFake, text: string): void {
  const bytes = sealedFixture(text);
  blobs.objects.set(BLOB, { sizeBytes: bytes.byteLength, bytes });
}

interface Harness {
  readonly store: StoreFake;
  readonly blobs: BlobsFake;
  readonly embedder: FakeEmbedder;
  readonly cipher: FakeCipher;
  readonly originals: OriginalCipher;
  readonly erasures: ErasuresFake;
  readonly backend: MemoryMetrics;
  readonly parsing: { calls: number };
  readonly handler: ReturnType<typeof createIngestHandler>;
}

interface HarnessOptions {
  readonly records?: MaterialRecord[];
  readonly outliner?: MaterialOutliner;
  readonly maxAttempts?: number;
}

function harness(options: HarnessOptions = {}): Harness {
  const store = storeFake(...(options.records ?? [record()]));
  const blobs = blobFake();
  const embedder = fakeEmbedder();
  const cipher = fakeCipher();
  const erasures = erasuresFake();
  const backend = createMemoryMetrics();
  const parsing = { calls: 0 };
  const parse = (input: ParseInput): Promise<ParsedDocument> => {
    parsing.calls += 1;
    return parseText(input);
  };
  const deps: IngestDeps = {
    store,
    blobs,
    parsers: parsersFor(parse),
    chunk: chunkDocument,
    embedder,
    cipher,
    originals,
    erasures,
    outliner: options.outliner ?? createHeadingOutliner(),
    metrics: declareAporiaMetrics(backend),
    now: () => 0,
    maxAttempts: options.maxAttempts ?? 3,
  };
  return {
    store,
    blobs,
    embedder,
    cipher,
    originals,
    erasures,
    backend,
    parsing,
    handler: createIngestHandler(deps),
  };
}

function jobOf(attempt: number, ownerId = OWNER, materialId = MATERIAL): Job<IngestPayload> {
  return {
    id: "job-1",
    kind: "material.ingest",
    ownerId,
    payload: { materialId },
    attempt,
    status: "running",
    progress: null,
    resultRef: null,
  };
}

const context: JobContext = {
  signal: new AbortController().signal,
  progress: () => Promise.resolve(),
};

function status(h: Harness): string | undefined {
  return h.store.rows.get(MATERIAL)?.status;
}

describe("createIngestHandler: ready path", () => {
  it("ingests a queued material to ready with sealed vectors and an outline", async () => {
    const h = harness();
    putText(h.blobs, "# Title\n\nFirst paragraph.\n\nSecond paragraph.");
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();

    expect(status(h)).toBe("ready");
    const completed = h.store.completed;
    expect(completed?.chunks.map((chunk) => chunk.ordinal)).toEqual([0, 1]);
    for (const chunk of completed?.chunks ?? []) {
      expect(chunk.embedding.model).toBe(MODEL);
      const opened = await openVector(h.cipher, OWNER, chunk.embedding, DIMENSIONS);
      expect(Array.from(opened)).toEqual(Array.from(vectorFor(chunk.content)));
    }
    expect(completed?.summary).toBe("First paragraph.");
    expect(completed?.outline).toEqual([{ title: "Title", children: [] }]);
    expect(
      h.backend.counterValue(DECLARED_COUNTERS.materialIngests.name, {
        kind: "markdown",
        outcome: "ready",
      }),
    ).toBe(1);
    expect(h.backend.observations(DECLARED_HISTOGRAMS.materialIngestDuration.name)).toHaveLength(1);
  });
});

describe("createIngestHandler: parse failures", () => {
  it("fails a corrupt file with the parser code and does not retry", async () => {
    const h = harness();
    putText(h.blobs, "%%corrupt");
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();

    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "corrupt-file",
    });
    expect(h.embedder.batches).toEqual([]);
    expect(
      h.backend.counterValue(DECLARED_COUNTERS.materialIngests.name, {
        kind: "markdown",
        outcome: "failed",
      }),
    ).toBe(1);
  });
});

describe("createIngestHandler: retries", () => {
  it("rethrows an embedding outage below the attempt limit so the job retries", async () => {
    const h = harness({ maxAttempts: 3 });
    putText(h.blobs, "A paragraph.");
    h.embedder.failure = new EmbeddingUnavailable("embedding backend down");
    await expect(h.handler(jobOf(1), context)).rejects.toThrow(EmbeddingUnavailable);
    expect(status(h)).toBe("processing");
  });

  it("resumes a material left processing by a failed attempt", async () => {
    const h = harness({ maxAttempts: 3 });
    putText(h.blobs, "A paragraph.");
    h.embedder.failure = new EmbeddingUnavailable("embedding backend down");
    await expect(h.handler(jobOf(1), context)).rejects.toThrow(EmbeddingUnavailable);

    h.embedder.failure = undefined;
    await expect(h.handler(jobOf(2), context)).resolves.toBeNull();
    expect(status(h)).toBe("ready");
  });

  it("fails with embedding-unavailable on the last attempt instead of throwing", async () => {
    const h = harness({ maxAttempts: 3 });
    putText(h.blobs, "A paragraph.");
    h.embedder.failure = new EmbeddingUnavailable("embedding backend down");
    await expect(h.handler(jobOf(3), context)).resolves.toBeNull();

    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "embedding-unavailable",
    });
    expect(
      h.backend.counterValue(DECLARED_COUNTERS.materialIngests.name, {
        kind: "markdown",
        outcome: "failed",
      }),
    ).toBe(1);
  });

  it("ends a non-embedding error as ingest-failed on the last attempt", async () => {
    const h = harness({ maxAttempts: 2 });
    putText(h.blobs, "A paragraph.");
    h.cipher.failure = new Error("key service unreachable");
    await expect(h.handler(jobOf(1), context)).rejects.toThrow("key service unreachable");
    await expect(h.handler(jobOf(2), context)).resolves.toBeNull();
    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "ingest-failed",
    });
  });
});

describe("createIngestHandler: skipped jobs", () => {
  it("skips a material that is no longer queued without parsing it", async () => {
    const h = harness({ records: [record({ status: "ready" })] });
    putText(h.blobs, "A paragraph.");
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();

    expect(h.parsing.calls).toBe(0);
    expect(status(h)).toBe("ready");
    expect(
      h.backend.counterValue(DECLARED_COUNTERS.materialIngests.name, {
        kind: "markdown",
        outcome: "skipped",
      }),
    ).toBe(1);
  });

  it("skips a job for a missing material or one owned by someone else", async () => {
    const h = harness();
    putText(h.blobs, "A paragraph.");
    await expect(h.handler(jobOf(1, OTHER), context)).resolves.toBeNull();
    await expect(
      h.handler(jobOf(1, OWNER, "00000000-0000-4000-8000-0000000000d4"), context),
    ).resolves.toBeNull();

    expect(status(h)).toBe("queued");
    expect(h.parsing.calls).toBe(0);
    expect(
      h.backend.counterValue(DECLARED_COUNTERS.materialIngests.name, {
        kind: "unknown",
        outcome: "skipped",
      }),
    ).toBe(2);
  });
});

describe("createIngestHandler: empty and missing blobs", () => {
  it("fails an empty document with empty-document", async () => {
    const h = harness();
    putText(h.blobs, "   \n\n  ");
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();
    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "empty-document",
    });
    expect(h.embedder.batches).toEqual([]);
  });

  it("fails a material whose blob is missing with blob-missing", async () => {
    const h = harness();
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();
    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "blob-missing",
    });
  });

  it("fails a blob over the size cap with too-large before reading it", async () => {
    const h = harness();
    h.blobs.objects.set(BLOB, {
      sizeBytes: h.originals.sealedLength(MATERIAL_MAX_BYTES) + 1,
      bytes: new Uint8Array(0),
    });
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();
    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "too-large",
    });
  });

  it("embeds the chunks in batches of INGEST_EMBED_BATCH", async () => {
    const h = harness();
    const paragraphs = Array.from(
      { length: INGEST_EMBED_BATCH * 2 + 6 },
      (_, i) => `Paragraph ${String(i)}.`,
    );
    putText(h.blobs, paragraphs.join("\n\n"));
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();
    expect(h.embedder.batches).toEqual([INGEST_EMBED_BATCH, INGEST_EMBED_BATCH, 6]);
    expect(h.store.completed?.chunks).toHaveLength(INGEST_EMBED_BATCH * 2 + 6);
  });

  it("tolerates an outliner failure: the material is ready with no summary or outline", async () => {
    const failing: MaterialOutliner = { outline: () => Promise.reject(new Error("model timeout")) };
    const h = harness({ outliner: failing });
    putText(h.blobs, "A paragraph.");
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();
    expect(h.store.completed).toMatchObject({ summary: null, outline: [] });
    expect(status(h)).toBe("ready");
  });
});

describe("createIngestHandler: original files", () => {
  it("fails with original-unreadable when the blob was sealed for another material", async () => {
    const h = harness();
    const bytes = sealedFixture(
      "A paragraph.",
      originalAad(OWNER, "00000000-0000-4000-8000-0000000000e5"),
    );
    h.blobs.objects.set(BLOB, { sizeBytes: bytes.byteLength, bytes });
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();

    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "original-unreadable",
    });
    expect(h.embedder.batches).toEqual([]);
  });

  it("fails with original-unreadable when the stored bytes are not sealed at all", async () => {
    const h = harness();
    const bytes = encoder.encode("A paragraph.");
    h.blobs.objects.set(BLOB, { sizeBytes: bytes.byteLength, bytes });
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();

    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "original-unreadable",
    });
  });
});

describe("createIngestHandler: commit re-check (purge gap)", () => {
  it("aborts without writing when the material is removed before the commit", async () => {
    const h = harness();
    putText(h.blobs, "A paragraph.");
    const readRow = h.store.get;
    let reads = 0;
    // The first read is the handler's own; the second is the re-check just before the commit, which finds no row.
    h.store.get = (ownerId, id) => {
      reads += 1;
      return reads === 1 ? readRow(ownerId, id) : Promise.resolve(undefined);
    };
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();

    expect(h.store.completed).toBeUndefined();
    expect(status(h)).toBe("processing");
    expect(
      h.backend.counterValue(DECLARED_COUNTERS.materialIngests.name, {
        kind: "markdown",
        outcome: "aborted",
      }),
    ).toBe(1);
  });

  it("fails the material with erasure-pending, without retrying, when the owner's account erasure is pending", async () => {
    const h = harness();
    putText(h.blobs, "A paragraph.");
    h.erasures.pendingOwners.add(OWNER);
    await expect(h.handler(jobOf(1), context)).resolves.toBeNull();

    expect(h.store.completed).toBeUndefined();
    expect(h.store.rows.get(MATERIAL)).toMatchObject({
      status: "failed",
      failureCode: "erasure-pending",
    });
    expect(
      h.backend.counterValue(DECLARED_COUNTERS.materialIngests.name, {
        kind: "markdown",
        outcome: "aborted",
      }),
    ).toBe(1);
  });
});
