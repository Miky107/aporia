import { describe, expect, it } from "vitest";
import { MATERIAL_LIST_MAX } from "./limits.js";
import { createMaterialsReader } from "./reader.js";
import type { MaterialsSearch } from "./search.js";
import type { MaterialHit, MaterialsReader } from "../../ports/materials.js";
import type { MaterialRecord, MaterialsStore } from "../../ports/materials-store.js";

const OWNER = "owner-a";
const OTHER = "owner-b";
const MATERIAL = "material-1";

function recordOf(
  ownerId: string,
  id: string,
  overrides: Partial<MaterialRecord> = {},
): MaterialRecord {
  return {
    id,
    ownerId,
    title: "Biology notes",
    kind: "markdown",
    origin: "upload",
    originUrl: null,
    mime: "text/markdown",
    sizeBytes: 120,
    sha256: "f".repeat(64),
    blobKey: "blob-secret-key",
    status: "ready",
    failureCode: null,
    chunkCount: 4,
    summary: "A short summary.",
    outline: [{ title: "Cells", children: [] }],
    createdAt: "2026-10-20T00:00:00.000Z",
    ...overrides,
  };
}

const HIT: MaterialHit = {
  materialId: MATERIAL,
  chunkId: "chunk-a",
  title: "Biology notes",
  sectionPath: ["Cells"],
  page: null,
  content: "Cells are the basic unit of life.",
  score: 0.03,
};

function readerOver(
  rows: readonly MaterialRecord[],
  search: MaterialsSearch = () => Promise.resolve([]),
) {
  const owned = (ownerId: string) => rows.filter((row) => row.ownerId === ownerId);
  const store: Pick<MaterialsStore, "get" | "list"> = {
    get: (ownerId, id) => Promise.resolve(owned(ownerId).find((row) => row.id === id)),
    list: (ownerId, limit) => Promise.resolve(owned(ownerId).slice(0, limit)),
  };
  return createMaterialsReader({ store, search });
}

describe("createMaterialsReader", () => {
  it("returns a public view without the owner, blob key or content hash", async () => {
    const reader: MaterialsReader = readerOver([recordOf(OWNER, MATERIAL)]);
    const view = await reader.get(OWNER, MATERIAL);
    expect(view).toMatchObject({
      id: MATERIAL,
      summary: "A short summary.",
      chunkCount: 4,
      status: "ready",
    });
    expect(view).not.toHaveProperty("ownerId");
    expect(view).not.toHaveProperty("blobKey");
    expect(view).not.toHaveProperty("sha256");
  });

  it("returns undefined for a material owned by someone else", async () => {
    const reader = readerOver([recordOf(OWNER, MATERIAL)]);
    await expect(reader.get(OTHER, MATERIAL)).resolves.toBeUndefined();
  });

  it("lists only the owner's materials, as views", async () => {
    const reader = readerOver([recordOf(OWNER, MATERIAL), recordOf(OTHER, "material-2")]);
    const views = await reader.list(OWNER, 10);
    expect(views.map((view) => view.id)).toEqual([MATERIAL]);
    expect(views[0]).not.toHaveProperty("blobKey");
  });

  it("caps the list limit at MATERIAL_LIST_MAX", async () => {
    const limits: number[] = [];
    const store: Pick<MaterialsStore, "get" | "list"> = {
      get: () => Promise.resolve(undefined),
      list: (_ownerId, limit) => {
        limits.push(limit);
        return Promise.resolve([]);
      },
    };
    const reader = createMaterialsReader({ store, search: () => Promise.resolve([]) });
    await reader.list(OWNER, 10_000);
    await reader.list(OWNER, 5);
    expect(limits).toEqual([MATERIAL_LIST_MAX, 5]);
  });

  it("delegates search to the search function with the same arguments", async () => {
    const calls: unknown[][] = [];
    const search = (ownerId: string, query: string, limit: number) => {
      calls.push([ownerId, query, limit]);
      return Promise.resolve([HIT]);
    };
    const reader = readerOver([], search);
    await expect(reader.search(OWNER, "cells", 3)).resolves.toEqual([HIT]);
    expect(calls).toEqual([[OWNER, "cells", 3]]);
  });
});
