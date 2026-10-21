import { EMBEDDING_DIMENSIONS } from "../../../../../packages/db/src/schema/_types/vector";
import type { EmbeddingModel } from "../../ports/embedding.js";

// Deterministic stand-in for a real embedding model, for tests and runs without Ollama. It is a signed bag of words:
// texts that share words share dimensions, so cosine similarity tracks lexical overlap.

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const SIGN_BIT = 0x80000000;
// Anything that is not a Unicode letter or digit separates tokens, so accented Spanish words stay whole.
const SEPARATOR = /[^\p{L}\p{N}]+/u;
const encoder = new TextEncoder();

export interface FakeEmbeddingOptions {
  readonly dimensions?: number;
  readonly model?: string;
}

export function createFakeEmbeddingModel(options: FakeEmbeddingOptions = {}): EmbeddingModel {
  const dimensions = options.dimensions ?? EMBEDDING_DIMENSIONS;
  if (!Number.isInteger(dimensions) || dimensions < 1) {
    throw new RangeError(`dimensions must be a positive integer, got ${String(dimensions)}`);
  }
  return {
    model: options.model ?? "fake-hash-1024",
    dimensions,
    embed: (inputs) => Promise.resolve(inputs.map((text) => embedText(text, dimensions))),
  };
}

function embedText(text: string, dimensions: number): Float32Array {
  const sums = new Float64Array(dimensions);
  for (const token of text.toLowerCase().split(SEPARATOR)) {
    if (token === "") {
      continue;
    }
    // One hash picks the index (low bits) and the sign (top bit).
    const hash = fnv1a(token);
    const index = hash % dimensions;
    sums[index] = (sums[index] ?? 0) + (hash >= SIGN_BIT ? -1 : 1);
  }
  return toUnitVector(sums);
}

function fnv1a(token: string): number {
  let hash = FNV_OFFSET_BASIS;
  for (const byte of encoder.encode(token)) {
    hash = Math.imul(hash ^ byte, FNV_PRIME) >>> 0;
  }
  return hash;
}

function toUnitVector(sums: Float64Array): Float32Array {
  let squared = 0;
  for (const value of sums) {
    squared += value * value;
  }
  const norm = Math.sqrt(squared);
  if (norm === 0) {
    // Empty or fully cancelling input: a fixed unit vector keeps every input embeddable.
    const fallback = new Float32Array(sums.length);
    fallback[0] = 1;
    return fallback;
  }
  return Float32Array.from(sums, (value) => value / norm);
}
