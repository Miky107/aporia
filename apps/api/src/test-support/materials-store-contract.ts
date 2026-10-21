/* eslint-disable max-lines-per-function -- one shared suite; each case is a short scenario over the same store */
import { createHash, randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import type {
  ChunkInput,
  MaterialRecord,
  MaterialsStore,
  NewMaterial,
} from "../ports/materials-store.js";

// The behaviour every MaterialsStore adapter must share. The memory store runs it in-process; the PostgreSQL store runs
// it against a real database. Each case uses fresh owners and hashes, so one database hosts all of them. Call this from
// inside a describe block; `makeStore` runs once per case.

const NOW = "2026-10-20T12:00:00.000Z";

/** A queued material for `ownerId`. The sha256 is unique per call unless the caller pins it. */
export function materialFixture(
  ownerId: string,
  overrides: Partial<NewMaterial> = {},
): NewMaterial {
  const id = randomUUID();
  return {
    id,
    ownerId,
    title: "Cell biology notes",
    kind: "markdown",
    origin: "upload",
    originUrl: null,
    mime: "text/markdown",
    sizeBytes: 2048,
    sha256: createHash("sha256").update(id).digest("hex"),
    blobKey: `materials/${id}`,
    createdAt: NOW,
    ...overrides,
  };
}

function chunk(ordinal: number, content: string, tag = `v${String(ordinal)}`): ChunkInput {
  return {
    ordinal,
    sectionPath: ["Cells", "Mitochondria"],
    kind: "paragraph",
    page: 3,
    content,
    embedding: { keyVersion: 1, ciphertext: `sealed:${tag}`, model: "test-embedding" },
  };
}

/** Creates a material, moves it to processing and completes it with `chunks`. */
async function readyMaterial(
  store: MaterialsStore,
  ownerId: string,
  chunks: readonly ChunkInput[],
): Promise<MaterialRecord> {
  const { material } = await store.createOrFind(materialFixture(ownerId));
  await store.markProcessing(ownerId, material.id);
  await store.complete(ownerId, material.id, { summary: null, outline: [], chunks });
  return material;
}

export function materialsStoreContract(makeStore: () => MaterialsStore): void {
  it("returns the owner's existing material for a repeated sha256, and dedupes per owner only", async () => {
    const store = makeStore();
    const owner = randomUUID();
    const sha256 = "a".repeat(64);
    const first = await store.createOrFind(materialFixture(owner, { sha256 }));
    const again = await store.createOrFind(materialFixture(owner, { sha256 }));
    expect(first.created).toBe(true);
    expect(first.material).toMatchObject({
      status: "queued",
      chunkCount: 0,
      summary: null,
      outline: [],
      sizeBytes: 2048,
      createdAt: NOW,
    });
    expect(again.created).toBe(false);
    expect(again.material.id).toBe(first.material.id);
    const otherOwner = await store.createOrFind(materialFixture(randomUUID(), { sha256 }));
    expect(otherOwner.created).toBe(true);
  });

  it("confines reads, listing, completion, search and removal to the owner", async () => {
    const store = makeStore();
    const owner = randomUUID();
    const stranger = randomUUID();
    const { material } = await store.createOrFind(materialFixture(owner));
    expect(await store.get(stranger, material.id)).toBeUndefined();
    expect(await store.list(stranger, 10)).toEqual([]);
    expect(await store.markProcessing(stranger, material.id)).toBe(false);
    await store.complete(stranger, material.id, {
      summary: "leak",
      outline: [],
      chunks: [chunk(0, "Stranger text")],
    });
    await store.fail(stranger, material.id, "stranger");
    expect(await store.remove(stranger, material.id)).toBeUndefined();
    expect(await store.get(owner, material.id)).toMatchObject({
      id: material.id,
      status: "queued",
      chunkCount: 0,
      summary: null,
    });
    expect(await store.list(owner, 10)).toHaveLength(1);
    expect(await store.ftsSearch(owner, "stranger", 5)).toEqual([]);
  });

  it("moves a material through queued, processing and ready, and replaces chunks on completion", async () => {
    const store = makeStore();
    const owner = randomUUID();
    const { material } = await store.createOrFind(materialFixture(owner));
    expect(await store.markProcessing(owner, material.id)).toBe(true);
    expect(await store.markProcessing(owner, material.id)).toBe(false);
    await store.complete(owner, material.id, {
      summary: "Cells and their parts",
      outline: [{ title: "Cells", children: [] }],
      chunks: [chunk(0, "Alpha"), chunk(1, "Beta")],
    });
    expect(await store.get(owner, material.id)).toMatchObject({
      status: "ready",
      chunkCount: 2,
      summary: "Cells and their parts",
      outline: [{ title: "Cells", children: [] }],
    });
    expect((await store.list(owner, 10)).map((item) => item.chunkCount)).toEqual([2]);
    await store.complete(owner, material.id, {
      summary: null,
      outline: [],
      chunks: [chunk(0, "Gamma")],
    });
    expect(await store.get(owner, material.id)).toMatchObject({ chunkCount: 1, summary: null });
    expect(await store.ftsSearch(owner, "alpha", 5)).toEqual([]);
    expect(await store.ftsSearch(owner, "gamma", 5)).toHaveLength(1);
    expect(await store.markProcessing(owner, material.id)).toBe(false);
  });

  it("records a failure only while the material is queued or processing", async () => {
    const store = makeStore();
    const owner = randomUUID();
    const queued = (await store.createOrFind(materialFixture(owner))).material;
    await store.fail(owner, queued.id, "parse_error");
    expect(await store.get(owner, queued.id)).toMatchObject({
      status: "failed",
      failureCode: "parse_error",
    });
    const ready = await readyMaterial(store, owner, [chunk(0, "Delta")]);
    await store.fail(owner, ready.id, "late_error");
    expect(await store.get(owner, ready.id)).toMatchObject({ status: "ready", failureCode: null });
  });

  it("removes a material, returns its blob key, and reports nothing on a second removal", async () => {
    const store = makeStore();
    const owner = randomUUID();
    const { material } = await store.createOrFind(materialFixture(owner));
    const removed = await store.remove(owner, material.id);
    expect(removed).toMatchObject({ id: material.id, blobKey: material.blobKey });
    expect(await store.get(owner, material.id)).toBeUndefined();
    expect(await store.remove(owner, material.id)).toBeUndefined();
  });

  it("finds ready passages that contain every query term, and nothing else", async () => {
    const store = makeStore();
    const owner = randomUUID();
    await readyMaterial(store, owner, [
      chunk(0, "The mitochondria produces energy for the cell."),
      chunk(1, "Ribosomes build proteins."),
    ]);
    const hits = await store.ftsSearch(owner, "mitochondria energy", 5);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({
      title: "Cell biology notes",
      sectionPath: ["Cells", "Mitochondria"],
      page: 3,
    });
    expect(hits[0]?.content).toContain("mitochondria");
    expect(hits[0]?.rank).toBeGreaterThan(0);
    expect(await store.ftsSearch(owner, "photosynthesis", 5)).toEqual([]);
    expect(await store.ftsSearch(owner, "mitochondria photosynthesis", 5)).toEqual([]);
    expect(await store.ftsSearch(randomUUID(), "mitochondria", 5)).toEqual([]);
  });

  it("returns sealed vectors of ready passages only, up to the limit", async () => {
    const store = makeStore();
    const owner = randomUUID();
    await store.createOrFind(materialFixture(owner));
    await readyMaterial(store, owner, [chunk(0, "Alpha", "a0"), chunk(1, "Beta", "a1")]);
    const refs = await store.embeddedChunks(owner, 10);
    expect(refs.map((ref) => ref.embedding.ciphertext).sort()).toEqual(["sealed:a0", "sealed:a1"]);
    expect(refs[0]?.embedding).toMatchObject({ keyVersion: 1, model: "test-embedding" });
    expect(await store.embeddedChunks(owner, 1)).toHaveLength(1);
    expect(await store.embeddedChunks(randomUUID(), 10)).toEqual([]);
  });

  it("erases every material of one owner and returns their blob keys", async () => {
    const store = makeStore();
    const owner = randomUUID();
    const keeper = randomUUID();
    const first = await readyMaterial(store, owner, [chunk(0, "Alpha")]);
    const second = (await store.createOrFind(materialFixture(owner))).material;
    const kept = await readyMaterial(store, keeper, [chunk(0, "Alpha")]);
    const blobKeys = await store.eraseOwner(owner);
    expect([...blobKeys].sort()).toEqual([first.blobKey, second.blobKey].sort());
    expect(await store.list(owner, 10)).toEqual([]);
    expect(await store.ftsSearch(owner, "alpha", 5)).toEqual([]);
    expect(await store.get(keeper, kept.id)).toMatchObject({ status: "ready" });
  });

  it("reports which blob keys still belong to a row, across owners, and returns keys only", async () => {
    const store = makeStore();
    const owner = randomUUID();
    const keptKey = `material-${randomUUID()}`;
    const otherKey = `material-${randomUUID()}`;
    const goneKey = `material-${randomUUID()}`;
    await store.createOrFind(materialFixture(owner, { blobKey: keptKey }));
    await store.createOrFind(materialFixture(randomUUID(), { blobKey: otherKey }));
    const gone = (await store.createOrFind(materialFixture(owner, { blobKey: goneKey }))).material;
    await store.remove(owner, gone.id);
    const found = await store.keysWithRows([
      keptKey,
      otherKey,
      goneKey,
      `material-${randomUUID()}`,
    ]);
    expect([...found].sort()).toEqual([keptKey, otherKey].sort());
    expect(await store.keysWithRows([])).toEqual(new Set());
  });
}
