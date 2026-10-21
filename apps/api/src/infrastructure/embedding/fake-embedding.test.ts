import { describe, expect, it } from "vitest";
import { EMBEDDING_DIMENSIONS } from "../../../../../packages/db/src/schema/_types/vector";
import type { EmbeddingModel } from "../../ports/embedding.js";
import { cosine } from "../../application/materials/vectors.js";
import { createFakeEmbeddingModel } from "./fake-embedding.js";

async function embedOne(model: EmbeddingModel, text: string): Promise<Float32Array> {
  const [vector] = await model.embed([text]);
  if (vector === undefined) {
    throw new Error("model returned no vector");
  }
  return vector;
}

describe("createFakeEmbeddingModel", () => {
  it("defaults to the schema width and a fixed model id", () => {
    const model = createFakeEmbeddingModel();
    expect(model.dimensions).toBe(EMBEDDING_DIMENSIONS);
    expect(model.model).toBe("fake-hash-1024");
  });

  it("rejects a width that is not a positive integer", () => {
    expect(() => createFakeEmbeddingModel({ dimensions: 0 })).toThrow(RangeError);
    expect(() => createFakeEmbeddingModel({ dimensions: 1.5 })).toThrow(RangeError);
  });

  it("returns one unit-length vector of the configured width per input, in order", async () => {
    const model = createFakeEmbeddingModel({ dimensions: 64 });
    const vectors = await model.embed(["cell membranes", "stock markets"]);
    expect(vectors).toHaveLength(2);
    for (const vector of vectors) {
      expect(vector).toHaveLength(64);
      const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
      expect(norm).toBeCloseTo(1, 5);
    }
  });

  it("is deterministic across instances", async () => {
    const first = await embedOne(createFakeEmbeddingModel(), "La función mitocondrial");
    const second = await embedOne(createFakeEmbeddingModel(), "La función mitocondrial");
    expect(Array.from(first)).toEqual(Array.from(second));
  });

  it("ignores case and punctuation", async () => {
    const model = createFakeEmbeddingModel({ dimensions: 128 });
    const plain = await embedOne(model, "hello world");
    const noisy = await embedOne(model, "Hello, WORLD!!");
    expect(Array.from(noisy)).toEqual(Array.from(plain));
  });

  it("gives empty or punctuation-only input a fixed unit vector at index 0", async () => {
    const model = createFakeEmbeddingModel({ dimensions: 16 });
    for (const text of ["", "  ", "!?-"]) {
      const vector = await embedOne(model, text);
      expect(vector[0]).toBe(1);
      expect(vector.slice(1).every((value) => value === 0)).toBe(true);
    }
  });

  it("scores texts that share words above unrelated texts", async () => {
    const model = createFakeEmbeddingModel({ dimensions: 1024 });
    const query = await embedOne(model, "la función mitocondrial de la célula");
    const related = await embedOne(model, "función mitocondrial: energía de la célula");
    const unrelated = await embedOne(model, "historia del imperio romano y sus provincias");
    expect(cosine(query, related)).toBeGreaterThan(cosine(query, unrelated));
    expect(cosine(query, query)).toBeCloseTo(1, 5);
  });
});
