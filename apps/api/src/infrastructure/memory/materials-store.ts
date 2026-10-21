import { randomUUID } from "node:crypto";
import type {
  ChunkInput,
  ChunkRef,
  CompleteMaterialInput,
  CreateMaterialResult,
  EmbeddedChunkRef,
  MaterialRecord,
  MaterialsStore,
  NewMaterial,
  SealedVector,
} from "../../ports/materials-store.js";

// In-process materials store with the same owner scoping, status rules and ordering as the PostgreSQL adapter.
// Full-text search is an approximation of the 'simple' configuration: tokens are lowercased Unicode letter, digit and
// underscore runs, there is no stemming, every query term must occur (plainto_tsquery joins terms with AND), and results
// rank by total term occurrences instead of ts_rank_cd.

const TOKEN = /[\p{L}\p{N}_]+/gu;

interface StoredChunk {
  readonly chunkId: string;
  readonly ordinal: number;
  readonly sectionPath: readonly string[];
  readonly page: number | null;
  readonly content: string;
  readonly embedding: SealedVector;
}

interface MemoryState {
  readonly documents: Map<string, MaterialRecord>;
  readonly chunks: Map<string, readonly StoredChunk[]>;
}

/** Runs `work` now and reports its outcome as a promise, so a thrown error rejects as it does in PostgreSQL. */
function settle<T>(work: () => T): Promise<T> {
  return new Promise<T>((resolve) => {
    resolve(work());
  });
}

function tokenize(text: string): string[] {
  return text.toLowerCase().match(TOKEN) ?? [];
}

/** Descending order on strings; ISO timestamps and uuids compare correctly this way. */
function compareDesc(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? 1 : -1;
}

/** Newest first, id as the tie-breaker, the same order the PostgreSQL adapter uses. */
function newestFirst(a: MaterialRecord, b: MaterialRecord): number {
  return compareDesc(a.createdAt, b.createdAt) || compareDesc(a.id, b.id);
}

function ownedRecord(
  state: MemoryState,
  ownerId: string,
  materialId: string,
): MaterialRecord | undefined {
  const record = state.documents.get(materialId);
  return record?.ownerId === ownerId ? record : undefined;
}

function ownedRecords(state: MemoryState, ownerId: string): MaterialRecord[] {
  return [...state.documents.values()].filter((record) => record.ownerId === ownerId);
}

function readyRecords(state: MemoryState, ownerId: string): MaterialRecord[] {
  return ownedRecords(state, ownerId)
    .filter((record) => record.status === "ready")
    .sort(newestFirst);
}

function chunksOf(state: MemoryState, materialId: string): readonly StoredChunk[] {
  return state.chunks.get(materialId) ?? [];
}

function removeRecord(state: MemoryState, record: MaterialRecord): MaterialRecord {
  state.documents.delete(record.id);
  state.chunks.delete(record.id);
  return record;
}

function createOrFind(state: MemoryState, input: NewMaterial): CreateMaterialResult {
  const existing = ownedRecords(state, input.ownerId).find(
    (record) => record.sha256 === input.sha256,
  );
  if (existing !== undefined) return { created: false, material: existing };
  const material: MaterialRecord = {
    id: input.id,
    ownerId: input.ownerId,
    title: input.title,
    kind: input.kind,
    origin: input.origin,
    originUrl: input.originUrl,
    mime: input.mime,
    sizeBytes: input.sizeBytes,
    sha256: input.sha256,
    blobKey: input.blobKey,
    status: "queued",
    failureCode: null,
    chunkCount: 0,
    summary: null,
    outline: [],
    createdAt: input.createdAt,
  };
  state.documents.set(material.id, material);
  return { created: true, material };
}

function listOwned(state: MemoryState, ownerId: string, limit: number): MaterialRecord[] {
  return ownedRecords(state, ownerId).sort(newestFirst).slice(0, limit);
}

function markProcessing(state: MemoryState, ownerId: string, materialId: string): boolean {
  const record = ownedRecord(state, ownerId, materialId);
  if (record === undefined || record.status !== "queued") return false;
  state.documents.set(materialId, { ...record, status: "processing" });
  return true;
}

function storeChunk(chunk: ChunkInput): StoredChunk {
  return {
    chunkId: randomUUID(),
    ordinal: chunk.ordinal,
    sectionPath: [...chunk.sectionPath],
    page: chunk.page,
    content: chunk.content,
    embedding: { ...chunk.embedding },
  };
}

/** Unknown or foreign materials are a no-op. Duplicate ordinals fail before any write, like the unique index does. */
function completeOwned(
  state: MemoryState,
  ownerId: string,
  materialId: string,
  input: CompleteMaterialInput,
): void {
  const record = ownedRecord(state, ownerId, materialId);
  if (record === undefined) return;
  if (new Set(input.chunks.map((chunk) => chunk.ordinal)).size !== input.chunks.length) {
    throw new Error("chunk ordinals must be unique within a material");
  }
  state.documents.set(materialId, {
    ...record,
    status: "ready",
    summary: input.summary,
    outline: input.outline,
    chunkCount: input.chunks.length,
  });
  const stored = input.chunks.map(storeChunk).sort((a, b) => a.ordinal - b.ordinal);
  state.chunks.set(materialId, stored);
}

function failOwned(
  state: MemoryState,
  ownerId: string,
  materialId: string,
  failureCode: string,
): void {
  const record = ownedRecord(state, ownerId, materialId);
  if (record === undefined || (record.status !== "queued" && record.status !== "processing"))
    return;
  state.documents.set(materialId, { ...record, status: "failed", failureCode });
}

function removeOwned(
  state: MemoryState,
  ownerId: string,
  materialId: string,
): MaterialRecord | undefined {
  const record = ownedRecord(state, ownerId, materialId);
  return record === undefined ? undefined : removeRecord(state, record);
}

function toChunkRef(record: MaterialRecord, chunk: StoredChunk): ChunkRef {
  return {
    chunkId: chunk.chunkId,
    materialId: record.id,
    title: record.title,
    sectionPath: chunk.sectionPath,
    page: chunk.page,
    content: chunk.content,
  };
}

function countTerms(tokens: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
  return counts;
}

function ftsSearch(
  state: MemoryState,
  ownerId: string,
  query: string,
  limit: number,
): (ChunkRef & { readonly rank: number })[] {
  const terms = [...new Set(tokenize(query))];
  if (terms.length === 0) return [];
  const hits: (ChunkRef & { readonly rank: number })[] = [];
  for (const record of readyRecords(state, ownerId)) {
    for (const chunk of chunksOf(state, record.id)) {
      const counts = countTerms(tokenize(chunk.content));
      if (!terms.every((term) => (counts.get(term) ?? 0) > 0)) continue;
      const rank = terms.reduce((sum, term) => sum + (counts.get(term) ?? 0), 0);
      hits.push({ ...toChunkRef(record, chunk), rank });
    }
  }
  hits.sort((a, b) => b.rank - a.rank || (a.chunkId < b.chunkId ? -1 : 1));
  return hits.slice(0, limit);
}

function embeddedChunks(state: MemoryState, ownerId: string, limit: number): EmbeddedChunkRef[] {
  const refs: EmbeddedChunkRef[] = [];
  for (const record of readyRecords(state, ownerId)) {
    for (const chunk of chunksOf(state, record.id)) {
      refs.push({ ...toChunkRef(record, chunk), embedding: { ...chunk.embedding } });
    }
  }
  return refs.slice(0, limit);
}

function eraseOwner(state: MemoryState, ownerId: string): string[] {
  return ownedRecords(state, ownerId).map((record) => removeRecord(state, record).blobKey);
}

/** Cross-owner by design: the orphan sweep asks which keys still have a row, and gets keys only. */
function keysWithRows(state: MemoryState, blobKeys: readonly string[]): Set<string> {
  const wanted = new Set(blobKeys);
  const found = new Set<string>();
  for (const record of state.documents.values()) {
    if (wanted.has(record.blobKey)) found.add(record.blobKey);
  }
  return found;
}

export function createMemoryMaterialsStore(): MaterialsStore {
  const state: MemoryState = { documents: new Map(), chunks: new Map() };
  return {
    createOrFind: (input) => settle(() => createOrFind(state, input)),
    get: (ownerId, materialId) => settle(() => ownedRecord(state, ownerId, materialId)),
    list: (ownerId, limit) => settle(() => listOwned(state, ownerId, limit)),
    markProcessing: (ownerId, materialId) =>
      settle(() => markProcessing(state, ownerId, materialId)),
    complete: (ownerId, materialId, input) =>
      settle(() => {
        completeOwned(state, ownerId, materialId, input);
      }),
    fail: (ownerId, materialId, failureCode) =>
      settle(() => {
        failOwned(state, ownerId, materialId, failureCode);
      }),
    remove: (ownerId, materialId) => settle(() => removeOwned(state, ownerId, materialId)),
    ftsSearch: (ownerId, query, limit) => settle(() => ftsSearch(state, ownerId, query, limit)),
    embeddedChunks: (ownerId, limit) => settle(() => embeddedChunks(state, ownerId, limit)),
    eraseOwner: (ownerId) => settle(() => eraseOwner(state, ownerId)),
    keysWithRows: (blobKeys) => settle(() => keysWithRows(state, blobKeys)),
  };
}
