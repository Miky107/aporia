import { describe, expect, it } from "vitest";
import { EmbeddingUnavailable, type EmbeddingModel } from "../../ports/embedding.js";
import type { ChunkRef, EmbeddedChunkRef, MaterialsStore } from "../../ports/materials-store.js";
import { createMaterialsSearch } from "./search.js";
import { sealVector, type SealCipher } from "./vectors.js";

const OWNER = "owner-a";
const OTHER = "owner-b";
const MATERIAL = "material-1";
const MODEL = "fake-embed-1";
const QUERY_VECTOR = [1, 0, 0, 0];

interface Row {
  readonly ownerId: string;
  readonly chunk: EmbeddedChunkRef;
}

interface RowSpec {
  readonly ownerId?: string;
  readonly chunkId: string;
  readonly content: string;
  readonly vector: readonly number[];
  /** Learner whose key sealed the vector. Defaults to the owner; another value makes the row undecryptable. */
  readonly sealedUnder?: string;
  readonly model?: string;
}

/** Stateless stand-in for the field cipher: the learner id is bound into the ciphertext. */
function fakeCipher(): SealCipher {
  return {
    encrypt: (learnerId, plaintext) =>
      Promise.resolve({
        keyVersion: 1,
        ciphertext: Buffer.from(`${learnerId}|${plaintext}`).toString("base64"),
      }),
    decrypt: (learnerId, field) => {
      const [owner, ...rest] = Buffer.from(field.ciphertext, "base64").toString("utf8").split("|");
      if (owner !== learnerId) return Promise.reject(new Error("wrong learner"));
      return Promise.resolve(rest.join("|"));
    },
  };
}

async function row(spec: RowSpec): Promise<Row> {
  const ownerId = spec.ownerId ?? OWNER;
  const embedding = await sealVector(
    fakeCipher(),
    spec.sealedUnder ?? ownerId,
    Float32Array.from(spec.vector),
    spec.model ?? MODEL,
  );
  const chunk: EmbeddedChunkRef = {
    chunkId: spec.chunkId,
    materialId: MATERIAL,
    title: "Biology",
    sectionPath: ["Plants"],
    page: 3,
    content: spec.content,
    embedding,
  };
  return { ownerId, chunk };
}

interface FakeEmbedder extends EmbeddingModel {
  calls: number;
  failure: Error | undefined;
}

function fakeEmbedder(): FakeEmbedder {
  const embedder: FakeEmbedder = {
    model: MODEL,
    dimensions: 4,
    calls: 0,
    failure: undefined,
    embed: (inputs) => {
      embedder.calls += 1;
      if (embedder.failure !== undefined) return Promise.reject(embedder.failure);
      return Promise.resolve(inputs.map(() => Float32Array.from(QUERY_VECTOR)));
    },
  };
  return embedder;
}

function toRef(chunk: EmbeddedChunkRef): ChunkRef {
  return {
    chunkId: chunk.chunkId,
    materialId: chunk.materialId,
    title: chunk.title,
    sectionPath: chunk.sectionPath,
    page: chunk.page,
    content: chunk.content,
  };
}

/** Lexical leg matches the term as a substring, which is enough to exercise the fusion. */
function storeOver(rows: readonly Row[]): Pick<MaterialsStore, "ftsSearch" | "embeddedChunks"> {
  const ownedBy = (ownerId: string): EmbeddedChunkRef[] =>
    rows.filter((item) => item.ownerId === ownerId).map((item) => item.chunk);
  return {
    ftsSearch: (ownerId, query, limit) => {
      const term = query.toLowerCase();
      const matches = ownedBy(ownerId).filter((chunk) =>
        chunk.content.toLowerCase().includes(term),
      );
      return Promise.resolve(
        matches.slice(0, limit).map((chunk, index) => ({ ...toRef(chunk), rank: index + 1 })),
      );
    },
    embeddedChunks: (ownerId, limit) => Promise.resolve(ownedBy(ownerId).slice(0, limit)),
  };
}

function searchOver(rows: readonly Row[], embedder: FakeEmbedder = fakeEmbedder()) {
  const search = createMaterialsSearch({ store: storeOver(rows), embedder, cipher: fakeCipher() });
  return { search, embedder };
}

/**
 * chunk-a matches the query word and is orthogonal to the query vector; chunk-b matches the vector exactly and
 * never contains the word. Fusion must put chunk-a first, because both legs found it.
 */
async function corpus(): Promise<Row[]> {
  return [
    await row({
      chunkId: "chunk-a",
      content: "Photosynthesis converts light into chemical energy.",
      vector: [0, 1, 0, 0],
    }),
    await row({
      chunkId: "chunk-b",
      content: "Chlorophyll absorbs red light.",
      vector: [1, 0, 0, 0],
    }),
  ];
}

describe("createMaterialsSearch: ranking and ownership", () => {
  it("ranks a passage found by both legs above one found by the embedding leg alone", async () => {
    const { search } = searchOver(await corpus());
    const hits = await search(OWNER, "photosynthesis", 10);
    expect(hits.map((hit) => hit.chunkId)).toEqual(["chunk-a", "chunk-b"]);
    expect(hits[0]?.score).toBeGreaterThan(hits[1]?.score ?? Number.POSITIVE_INFINITY);
  });

  it("returns the passage fields and no embedding data", async () => {
    const rows = await corpus();
    const { search } = searchOver(rows);
    const hits = await search(OWNER, "photosynthesis", 10);
    expect(hits[0]).toEqual({
      materialId: MATERIAL,
      chunkId: "chunk-a",
      title: "Biology",
      sectionPath: ["Plants"],
      page: 3,
      content: "Photosynthesis converts light into chemical energy.",
      score: expect.any(Number) as number,
    });
    const serialized = JSON.stringify(hits);
    for (const item of rows) expect(serialized).not.toContain(item.chunk.embedding.ciphertext);
  });

  it("returns only the owner's passages", async () => {
    const rows = [
      ...(await corpus()),
      await row({
        ownerId: OTHER,
        chunkId: "chunk-x",
        content: "Photosynthesis in another library",
        vector: [1, 0, 0, 0],
      }),
    ];
    const { search } = searchOver(rows);
    expect((await search(OWNER, "photosynthesis", 10)).map((hit) => hit.chunkId)).toEqual([
      "chunk-a",
      "chunk-b",
    ]);
    expect((await search(OTHER, "photosynthesis", 10)).map((hit) => hit.chunkId)).toEqual([
      "chunk-x",
    ]);
  });

  it("skips sealed vectors that cannot be opened for this owner", async () => {
    const rows = [
      ...(await corpus()),
      await row({
        chunkId: "chunk-d",
        content: "Sealed under someone else",
        vector: [1, 0, 0, 0],
        sealedUnder: OTHER,
      }),
    ];
    const { search } = searchOver(rows);
    const hits = await search(OWNER, "photosynthesis", 10);
    expect(hits.map((hit) => hit.chunkId)).toEqual(["chunk-a", "chunk-b"]);
  });
});

describe("createMaterialsSearch: models, availability and bounds", () => {
  it("skips vectors sealed under another embedding model", async () => {
    const rows = [
      ...(await corpus()),
      await row({
        chunkId: "chunk-e",
        content: "Passage from an older model",
        vector: [1, 0, 0, 0],
        model: "old-model",
      }),
    ];
    const { search } = searchOver(rows);
    const hits = await search(OWNER, "photosynthesis", 10);
    expect(hits.map((hit) => hit.chunkId)).not.toContain("chunk-e");
  });

  it("keeps the lexical leg when the embedding backend is unavailable", async () => {
    const embedder = fakeEmbedder();
    embedder.failure = new EmbeddingUnavailable("embedding backend down");
    const { search } = searchOver(await corpus(), embedder);
    const hits = await search(OWNER, "photosynthesis", 10);
    expect(hits.map((hit) => hit.chunkId)).toEqual(["chunk-a"]);
  });

  it("returns nothing for a blank query or a non-positive limit, without embedding", async () => {
    const embedder = fakeEmbedder();
    const { search } = searchOver(await corpus(), embedder);
    await expect(search(OWNER, "   ", 10)).resolves.toEqual([]);
    await expect(search(OWNER, "photosynthesis", 0)).resolves.toEqual([]);
    expect(embedder.calls).toBe(0);
  });

  it("returns at most limit hits, best first", async () => {
    const { search } = searchOver(await corpus());
    const hits = await search(OWNER, "photosynthesis", 1);
    expect(hits.map((hit) => hit.chunkId)).toEqual(["chunk-a"]);
  });
});
