import { EmbeddingUnavailable, type EmbeddingModel } from "../../ports/embedding.js";
import type { ChunkRef, EmbeddedChunkRef, MaterialsStore } from "../../ports/materials-store.js";
import type { MaterialHit } from "../../ports/materials.js";
import {
  MATERIAL_SEARCH_QUERY_MAX,
  SEARCH_LEG_LIMIT,
  SEARCH_RRF_K,
  SEARCH_SCAN_LIMIT,
} from "./limits.js";
import { fuseRanked } from "./rrf.js";
import { cosine, openVector, type SealCipher } from "./vectors.js";

export interface MaterialsSearchDeps {
  readonly store: Pick<MaterialsStore, "ftsSearch" | "embeddedChunks">;
  readonly embedder: EmbeddingModel;
  readonly cipher: SealCipher;
  readonly ftsLimit?: number;
  readonly vectorLimit?: number;
  readonly scanLimit?: number;
}

export type MaterialsSearch = (
  ownerId: string,
  query: string,
  limit: number,
) => Promise<readonly MaterialHit[]>;

interface Legs {
  readonly store: Pick<MaterialsStore, "ftsSearch" | "embeddedChunks">;
  readonly embedder: EmbeddingModel;
  readonly cipher: SealCipher;
  readonly ftsLimit: number;
  readonly vectorLimit: number;
  readonly scanLimit: number;
}

/**
 * Hybrid search over one owner's materials: a full-text leg and an embedding leg, fused by reciprocal rank. The
 * embedding leg opens the owner's sealed vectors in process and ranks them by cosine similarity (ADR-044, ADR-042).
 */
export function createMaterialsSearch(deps: MaterialsSearchDeps): MaterialsSearch {
  const legs: Legs = {
    store: deps.store,
    embedder: deps.embedder,
    cipher: deps.cipher,
    ftsLimit: deps.ftsLimit ?? SEARCH_LEG_LIMIT,
    vectorLimit: deps.vectorLimit ?? SEARCH_LEG_LIMIT,
    scanLimit: deps.scanLimit ?? SEARCH_SCAN_LIMIT,
  };
  return (ownerId, query, limit) => runSearch(legs, ownerId, query, limit);
}

async function runSearch(
  legs: Legs,
  ownerId: string,
  query: string,
  limit: number,
): Promise<MaterialHit[]> {
  const text = query.trim().slice(0, MATERIAL_SEARCH_QUERY_MAX).trim();
  if (text === "" || limit <= 0) return [];
  const [lexical, semantic] = await Promise.all([
    legs.store.ftsSearch(ownerId, text, legs.ftsLimit),
    semanticLeg(legs, ownerId, text),
  ]);
  const pool = new Map<string, ChunkRef>();
  for (const ref of [...lexical, ...semantic]) pool.set(ref.chunkId, ref);
  const fused = fuseRanked([lexical.map(chunkIdOf), semantic.map(chunkIdOf)], SEARCH_RRF_K);
  const hits: MaterialHit[] = [];
  for (const { id, score } of fused) {
    const ref = pool.get(id);
    if (ref !== undefined) hits.push(toHit(ref, score));
  }
  return hits.slice(0, limit);
}

/** Ranks the owner's sealed chunks by similarity to the query. Without an embedding the leg is empty, not fatal. */
async function semanticLeg(legs: Legs, ownerId: string, text: string): Promise<ChunkRef[]> {
  const query = await embedQuery(legs.embedder, text);
  if (query === undefined) return [];
  const chunks = await legs.store.embeddedChunks(ownerId, legs.scanLimit);
  const scored = await Promise.all(
    chunks.map(async (chunk) => ({ chunk, score: await scoreChunk(legs, ownerId, chunk, query) })),
  );
  return scored
    .filter((item): item is { chunk: EmbeddedChunkRef; score: number } => item.score !== undefined)
    .sort((a, b) => b.score - a.score)
    .slice(0, legs.vectorLimit)
    .map(({ chunk }) => refOf(chunk));
}

async function embedQuery(
  embedder: EmbeddingModel,
  text: string,
): Promise<Float32Array | undefined> {
  try {
    const [vector] = await embedder.embed([text]);
    return vector;
  } catch (error) {
    if (error instanceof EmbeddingUnavailable) return undefined;
    throw error;
  }
}

/** Cosine score of one sealed chunk, or undefined when it cannot be compared: another model, or a decrypt failure. */
async function scoreChunk(
  legs: Legs,
  ownerId: string,
  chunk: EmbeddedChunkRef,
  query: Float32Array,
): Promise<number | undefined> {
  if (chunk.embedding.model !== legs.embedder.model) return undefined;
  try {
    const vector = await openVector(
      legs.cipher,
      ownerId,
      chunk.embedding,
      legs.embedder.dimensions,
    );
    return cosine(query, vector);
  } catch {
    return undefined;
  }
}

function chunkIdOf(ref: ChunkRef): string {
  return ref.chunkId;
}

/** Copies the passage fields only. The embedding stays in the store row and is never part of a hit. */
function refOf(chunk: EmbeddedChunkRef): ChunkRef {
  return {
    chunkId: chunk.chunkId,
    materialId: chunk.materialId,
    title: chunk.title,
    sectionPath: chunk.sectionPath,
    page: chunk.page,
    content: chunk.content,
  };
}

function toHit(ref: ChunkRef, score: number): MaterialHit {
  return {
    materialId: ref.materialId,
    chunkId: ref.chunkId,
    title: ref.title,
    sectionPath: ref.sectionPath,
    page: ref.page,
    content: ref.content,
    score,
  };
}
