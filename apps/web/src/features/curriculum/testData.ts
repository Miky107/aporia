import type { ConceptLink, CoverageRow, CurriculumVersion, Job } from "./api";

/** A small compiled curriculum for tests: three ideas where `b` builds on `a` and `c` builds on both. */
export const VERSION: CurriculumVersion = {
  version: 2,
  inputHash: "hash",
  createdAt: "2026-10-18T10:00:00Z",
  compiled: {
    concepts: [
      { key: "c", title: "Gamma idea", summary: "Third summary.", sectionIds: [] },
      { key: "a", title: "Alpha idea", summary: "First summary.", sectionIds: [] },
      { key: "b", title: "Beta idea", summary: "", sectionIds: [] },
    ],
    prerequisites: [
      { from: "b", to: "a", confidence: 0.9 },
      { from: "c", to: "a", confidence: 0.8 },
      { from: "c", to: "b", confidence: 0.7 },
    ],
    path: ["a", "b", "missing", "c"],
    representations: [],
    repairs: [],
  },
};

export function job(status: Job["status"], progress: number | null = null): Job {
  return {
    id: "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c2d",
    kind: "curriculum.compile",
    status,
    attempt: 1,
    progress,
    resultRef: null,
  };
}

export function link(id: string, overrides: Partial<ConceptLink> = {}): ConceptLink {
  return {
    id,
    sessionId: "0190c1d2-3e4f-7a5b-8c6d-7e8f9a0b1c3a",
    nodeAId: "node-a",
    nodeBId: "node-b",
    fromTitle: null,
    toTitle: null,
    relation: "analogy",
    mapping: null,
    status: "suggested",
    score: 0.82,
    origin: "system",
    recordedAt: "2026-10-18T10:00:00Z",
    decidedAt: null,
    ...overrides,
  };
}

export function coverage(
  conceptKey: string,
  current: CoverageRow["current"],
  marks: CoverageRow["marks"] = {},
): CoverageRow {
  return { conceptKey, current, lastAt: "2026-10-19T10:00:00Z", marks };
}
