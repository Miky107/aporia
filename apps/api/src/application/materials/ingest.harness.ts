import { createMemoryMetrics, type MemoryMetrics } from "../../adapters/metrics/memory.js";
import { declareAporiaMetrics } from "../../adapters/metrics/registry.js";
import type { BlobReadable, BlobStore } from "../../ports/blob-store.js";
import {
  ParseError,
  type DocumentParser,
  type ParseInput,
  type ParsedBlock,
  type ParsedDocument,
} from "../../ports/document-parser.js";
import type { ErasureStore } from "../../ports/erasure-store.js";
import type { EmbeddingModel } from "../../ports/embedding.js";
import type { Job, JobContext } from "../../ports/jobs.js";
import type {
  CompleteMaterialInput,
  MaterialRecord,
  MaterialsStore,
} from "../../ports/materials-store.js";
import type { MaterialKind, MaterialOutliner } from "../../ports/materials.js";
import { createHeadingOutliner } from "./outliner.js";
import {
  createIngestHandler,
  type ChunkDraft,
  type IngestDeps,
  type IngestPayload,
} from "./ingest.js";
import { originalAad, OriginalUnreadable, type OriginalCipher } from "./originals.js";
import type { SealCipher } from "./vectors.js";

export const OWNER = "00000000-0000-4000-8000-0000000000a1";
export const OTHER = "00000000-0000-4000-8000-0000000000b2";
export const MATERIAL = "00000000-0000-4000-8000-0000000000c3";
export const BLOB = "blob-1";
export const DIMENSIONS = 4;
export const MODEL = "fake-embed-1";

export const encoder = new TextEncoder();

export function record(overrides: Partial<MaterialRecord> = {}): MaterialRecord {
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

export function vectorFor(text: string): Float32Array {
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

export function sealedFixture(
  text: string,
  aad: Uint8Array = originalAad(OWNER, MATERIAL),
): Uint8Array {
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

export function putText(blobs: BlobsFake, text: string): void {
  const bytes = sealedFixture(text);
  blobs.objects.set(BLOB, { sizeBytes: bytes.byteLength, bytes });
}

export interface Harness {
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

export interface HarnessOptions {
  readonly records?: MaterialRecord[];
  readonly outliner?: MaterialOutliner;
  readonly maxAttempts?: number;
}

export function harness(options: HarnessOptions = {}): Harness {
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

export function jobOf(attempt: number, ownerId = OWNER, materialId = MATERIAL): Job<IngestPayload> {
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

export const context: JobContext = {
  signal: new AbortController().signal,
  progress: () => Promise.resolve(),
};

export function status(h: Harness): string | undefined {
  return h.store.rows.get(MATERIAL)?.status;
}
