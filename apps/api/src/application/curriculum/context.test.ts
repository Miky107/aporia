import { describe, expect, it } from "vitest";
import type { CompiledCurriculum } from "@aporia/graph";
import { curriculumContext } from "./context.js";

// Concepts a, b, c; path a, b, c. b requires a; c requires a and b (edge order: c->a, then c->b).
const CURRICULUM: CompiledCurriculum = {
  concepts: [
    { key: "a", title: "Alpha", summary: "first", sectionIds: ["s1"] },
    { key: "b", title: "Beta", summary: "second", sectionIds: ["s1"] },
    { key: "c", title: "Gamma", summary: "third", sectionIds: ["s2"] },
  ],
  prerequisites: [
    { from: "b", to: "a", confidence: 0.9 },
    { from: "c", to: "a", confidence: 0.8 },
    { from: "c", to: "b", confidence: 0.8 },
  ],
  path: ["a", "b", "c"],
  representations: [
    { conceptKey: "b", templateId: "function-curve", params: { expr: "x", a: 0, b: 1 } },
  ],
  repairs: [],
};

// Path c, a, b: the concept with two prerequisites comes first.
const FROM_C: CompiledCurriculum = { ...CURRICULUM, path: ["c", "a", "b"] };

// Chain: c requires b, b requires a. Only the direct prerequisite may be listed.
const CHAIN: CompiledCurriculum = {
  ...CURRICULUM,
  prerequisites: [
    { from: "c", to: "b", confidence: 0.9 },
    { from: "b", to: "a", confidence: 0.9 },
  ],
  path: ["c", "b", "a"],
};

const none = new Set<string>();

describe("curriculumContext", () => {
  it("returns null when there is no curriculum", () => {
    expect(curriculumContext(null, none)).toBeNull();
    expect(curriculumContext(null, new Set(["a"]))).toBeNull();
  });

  it("picks the first concept in path order without a coverage mark", () => {
    expect(curriculumContext(CURRICULUM, none)?.nextConcept).toEqual({ key: "a", title: "Alpha" });
    expect(curriculumContext(CURRICULUM, new Set(["a"]))?.nextConcept).toEqual({
      key: "b",
      title: "Beta",
    });
    expect(curriculumContext(CURRICULUM, new Set(["b"]))?.nextConcept).toEqual({
      key: "a",
      title: "Alpha",
    });
    expect(curriculumContext(FROM_C, new Set(["c"]))?.nextConcept).toEqual({
      key: "a",
      title: "Alpha",
    });
  });

  it("lists the next concept's unseen prerequisites in edge order", () => {
    expect(curriculumContext(FROM_C, none)?.unseenPrerequisites).toEqual([
      { key: "a", title: "Alpha" },
      { key: "b", title: "Beta" },
    ]);
    expect(curriculumContext(FROM_C, new Set(["a"]))?.unseenPrerequisites).toEqual([
      { key: "b", title: "Beta" },
    ]);
  });

  it("drops prerequisites that already carry a mark", () => {
    const ctx = curriculumContext(CURRICULUM, new Set(["a"]));
    expect(ctx?.nextConcept?.key).toBe("b");
    expect(ctx?.unseenPrerequisites).toEqual([]);
    expect(curriculumContext(FROM_C, new Set(["a", "b"]))?.unseenPrerequisites).toEqual([]);
  });
});

describe("curriculumContext: direct prerequisites, coverage and templates", () => {
  it("lists only direct prerequisites, never transitive ones", () => {
    const ctx = curriculumContext(CHAIN, none);
    expect(ctx?.nextConcept?.key).toBe("c");
    expect(ctx?.unseenPrerequisites).toEqual([{ key: "b", title: "Beta" }]);
  });

  it("returns a null next concept and no prerequisites when every concept is covered", () => {
    expect(curriculumContext(CURRICULUM, new Set(["a", "b", "c"]))).toEqual({
      nextConcept: null,
      unseenPrerequisites: [],
      suggestedTemplate: null,
    });
  });

  it("returns a null next concept for an empty path", () => {
    expect(curriculumContext({ ...CURRICULUM, path: [] }, none)?.nextConcept).toBeNull();
  });

  it("suggests the one template chosen for the next concept, and none when there is no clean mapping", () => {
    expect(curriculumContext(CURRICULUM, new Set(["a"]))?.suggestedTemplate).toBe("function-curve");
    expect(curriculumContext(CURRICULUM, none)?.suggestedTemplate).toBeNull();

    const conflicting: CompiledCurriculum = {
      ...CURRICULUM,
      representations: [
        { conceptKey: "a", templateId: "function-curve", params: {} },
        { conceptKey: "a", templateId: "riemann-area", params: {} },
      ],
    };
    expect(curriculumContext(conflicting, none)?.suggestedTemplate).toBeNull();
  });
});
