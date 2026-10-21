import { compileCurriculum } from "@aporia/graph";
import { describe, expect, it, vi } from "vitest";
import type { Thread } from "../../domain/thread/thread.js";
import type { StoredCurriculumVersion } from "../../ports/curriculum.js";
import type { MaterialRecord } from "../../ports/materials-store.js";
import { CURRICULUM_COMPILE_POLICY } from "./compile-handler.js";
import { createCurriculumSource, SOURCE_LIMITS } from "./source.js";

const OWNER = "owner-1";
const THREAD = "thread-1";

const THREAD_ROW: Thread = {
  id: THREAD,
  ownerId: OWNER,
  title: "Calculus",
  goal: "Understand calculus",
  lang: "es",
  mode: "learn",
  modeSource: "pending",
  state: "active",
  lastMomentId: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

function material(id: string, overrides: Partial<MaterialRecord> = {}): MaterialRecord {
  return {
    id,
    ownerId: OWNER,
    title: `Notes ${id}`,
    kind: "markdown",
    origin: "upload",
    originUrl: null,
    mime: "text/markdown",
    sizeBytes: 100,
    sha256: `sha-${id}`,
    blobKey: `blob-${id}`,
    status: "ready",
    failureCode: null,
    chunkCount: 1,
    summary: `Summary of ${id}`,
    outline: [],
    createdAt: "2026-10-01T00:00:00.000Z",
    ...overrides,
  };
}

const OUTLINE = [
  { id: "s1", title: "Limits", order: 1 },
  { id: "s2", title: "Derivatives", order: 2 },
];

const compiled = compileCurriculum(
  {
    concepts: [
      { key: "limits", title: "Limits", summary: "What a limit is", sectionIds: ["s1"] },
      { key: "derivatives", title: "Derivatives", summary: "Rate of change", sectionIds: ["s2"] },
    ],
    prerequisites: [{ from: "derivatives", to: "limits", confidence: 0.9 }],
    representations: [],
  },
  OUTLINE,
  CURRICULUM_COMPILE_POLICY,
);
if (!compiled.ok) throw new Error("fixture must compile");

const LATEST: StoredCurriculumVersion = {
  id: "v1",
  threadId: THREAD,
  version: 1,
  inputHash: "hash-1",
  createdAt: new Date(0),
  compiled: compiled.curriculum,
};

function deps(
  thread: Thread | null = THREAD_ROW,
  materials: MaterialRecord[] = [],
  latest: StoredCurriculumVersion | null = null,
) {
  return {
    threads: { findById: vi.fn(() => Promise.resolve(thread ?? undefined)) },
    materials: {
      list: vi.fn(() => Promise.resolve(materials)),
      get: vi.fn((_ownerId: string, materialId: string) =>
        Promise.resolve(materials.find((material) => material.id === materialId)),
      ),
    },
    curriculum: { latest: vi.fn(() => Promise.resolve(latest)) },
  };
}

describe("createCurriculumSource", () => {
  it("reads the thread, the ready materials and the concept keys of the latest version", async () => {
    const outline = [{ title: "Intro", children: [{ title: "Sub", children: [] }] }];
    const source = createCurriculumSource(
      deps(THREAD_ROW, [material("m1", { outline }), material("m2", { status: "queued" })], LATEST),
    );

    const input = await source.load(OWNER, THREAD);

    expect(input.goal).toBe("Understand calculus");
    expect(input.lang).toBe("es");
    expect(input.outline).toEqual([
      { id: "m1#0", title: "Notes m1", order: 0 },
      { id: "m1#1", title: "Intro", order: 1 },
      { id: "m1#2", title: "Sub", order: 2 },
    ]);
    expect(input.document).toBe("# Notes m1\nSummary of m1");
    expect([...input.existingKeys].sort()).toEqual(["derivatives", "limits"]);
    expect(input.materials).toEqual([{ id: "m1", version: "sha-m1" }]);
  });

  it("falls back to the product default language and has no existing keys before the first version", async () => {
    const source = createCurriculumSource(deps({ ...THREAD_ROW, lang: null }, [material("m1")]));

    const input = await source.load(OWNER, THREAD);

    expect(input.lang).toBe("en");
    expect(input.existingKeys).toEqual([]);
  });

  it("rejects a thread the owner does not have with not_found", async () => {
    const source = createCurriculumSource(deps(null));

    await expect(source.load(OWNER, THREAD)).rejects.toMatchObject({ kind: "not_found" });
  });
});

describe("createCurriculumSource: limits, selection and goal", () => {
  it("caps the outline at the contract limit and drops blank headings", async () => {
    const outline = Array.from({ length: 100 }, (_, i) => ({
      title: i % 10 === 0 ? "   " : `Heading ${String(i)}`,
      children: [],
    }));
    const source = createCurriculumSource(deps(THREAD_ROW, [material("m1", { outline })]));

    const input = await source.load(OWNER, THREAD);

    expect(input.outline).toHaveLength(SOURCE_LIMITS.outline);
    expect(input.outline.every((section) => section.title.trim().length > 0)).toBe(true);
  });

  it("caps the document at the contract limit in UTF-16 units", async () => {
    const source = createCurriculumSource(
      deps(THREAD_ROW, [material("m1", { summary: "x".repeat(30000) })]),
    );

    const input = await source.load(OWNER, THREAD);

    expect(input.document).toHaveLength(SOURCE_LIMITS.document);
  });

  it("reads exactly the named materials in the order given, skipping unknown and not-ready ones", async () => {
    const source = createCurriculumSource(
      deps(THREAD_ROW, [material("m1"), material("m2"), material("m3", { status: "queued" })]),
    );

    const input = await source.load(OWNER, THREAD, { materialIds: ["m2", "m3", "m1", "missing"] });

    expect(input.materials).toEqual([
      { id: "m2", version: "sha-m2" },
      { id: "m1", version: "sha-m1" },
    ]);
  });

  it("takes the goal from the request when one is given and from the thread otherwise", async () => {
    const source = createCurriculumSource(deps(THREAD_ROW, [material("m1")]));

    expect((await source.load(OWNER, THREAD, { goal: "Only derivatives" })).goal).toBe(
      "Only derivatives",
    );
    expect((await source.load(OWNER, THREAD, {})).goal).toBe("Understand calculus");
  });
});
