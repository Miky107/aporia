import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  compileCurriculum,
  compileInputHash,
  diffCurricula,
  placeNodes,
  repairCycles,
  type CompilePolicy,
  type CurriculumConcept,
  type CurriculumDraft,
  type OutlineSection,
} from "./index.js";

const policy: CompilePolicy = { maxConcepts: 20, maxPrerequisites: 40, minEdgeConfidence: 0.4 };
const outline: OutlineSection[] = [
  { id: "s1", title: "Intro", order: 1 },
  { id: "s2", title: "Core", order: 2 },
  { id: "s3", title: "Apps", order: 3 },
];
const concept = (key: string, sectionIds: string[] = ["s1"]): CurriculumConcept => ({
  key,
  title: key,
  summary: `about ${key}`,
  sectionIds,
});
const draft = (over: Partial<CurriculumDraft> = {}): CurriculumDraft => ({
  concepts: [concept("limit"), concept("derivative", ["s2"]), concept("chain-rule", ["s3"])],
  prerequisites: [
    { from: "derivative", to: "limit", confidence: 0.9 },
    { from: "chain-rule", to: "derivative", confidence: 0.8 },
  ],
  representations: [],
  ...over,
});

function expectCompiled(result: ReturnType<typeof compileCurriculum>) {
  if (!result.ok) throw new Error(`expected a curriculum, got ${JSON.stringify(result.issues)}`);
  return result.curriculum;
}

describe("compileCurriculum: happy path", () => {
  it("orders prerequisites first and keeps the outline order otherwise", () => {
    const curriculum = expectCompiled(compileCurriculum(draft(), outline, policy));
    expect(curriculum.path).toEqual(["limit", "derivative", "chain-rule"]);
    expect(curriculum.repairs).toEqual([]);
    expect(curriculum.prerequisites.map((e) => `${e.from}->${e.to}`)).toEqual([
      "chain-rule->derivative",
      "derivative->limit",
    ]);
  });

  it("is deterministic regardless of input order", () => {
    const shuffled = draft({
      concepts: [concept("chain-rule", ["s3"]), concept("limit"), concept("derivative", ["s2"])],
      prerequisites: [...draft().prerequisites].reverse(),
    });
    expect(compileCurriculum(shuffled, outline, policy)).toEqual(
      compileCurriculum(draft(), outline, policy),
    );
  });

  it("keeps a representation only when core accepts its template", () => {
    const ok = draft({
      representations: [
        {
          conceptKey: "derivative",
          templateId: "function-curve",
          params: { expr: "x^2", a: 0, b: 2 },
        },
      ],
    });
    expect(expectCompiled(compileCurriculum(ok, outline, policy)).representations).toHaveLength(1);
    const bad = draft({
      representations: [
        { conceptKey: "derivative", templateId: "function-curve", params: { expr: "x^2" } },
      ],
    });
    const curriculum = expectCompiled(compileCurriculum(bad, outline, policy));
    expect(curriculum.representations).toEqual([]);
    expect(curriculum.repairs).toEqual([
      { code: "template_rejected", subject: "derivative:function-curve" },
    ]);
  });

  it("drops representations for unknown concepts and records it", () => {
    const d = draft({
      representations: [
        { conceptKey: "ghost", templateId: "function-curve", params: { expr: "x", a: 0, b: 1 } },
      ],
    });
    const curriculum = expectCompiled(compileCurriculum(d, outline, policy));
    expect(curriculum.repairs).toEqual([
      { code: "unknown_representation_concept", subject: "ghost" },
    ]);
  });
});

describe("compileCurriculum: hard failures", () => {
  it.each([
    ["no concepts", draft({ concepts: [] }), "no_concepts"],
    [
      "too many concepts",
      draft({ concepts: Array.from({ length: 21 }, (_, i) => concept(`c-${String(i)}`)) }),
      "too_many_concepts",
    ],
    ["invalid key", draft({ concepts: [concept("Bad Key")] }), "invalid_key"],
    ["duplicate key", draft({ concepts: [concept("limit"), concept("limit")] }), "duplicate_key"],
    ["ungrounded concept", draft({ concepts: [concept("limit", ["nope"])] }), "ungrounded_concept"],
  ])("refuses a draft with %s", (_name, bad, code) => {
    const result = compileCurriculum(bad, outline, policy);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.map((i) => i.code)).toContain(code);
  });
});

describe("compileCurriculum: repairs", () => {
  it("drops unknown sections and records them", () => {
    const d = draft({
      concepts: [
        concept("limit", ["s1", "s9", "s9"]),
        concept("derivative", ["s2"]),
        concept("chain-rule", ["s3"]),
      ],
    });
    const curriculum = expectCompiled(compileCurriculum(d, outline, policy));
    expect(curriculum.concepts[0]?.sectionIds).toEqual(["s1"]);
    expect(curriculum.repairs).toEqual([{ code: "unknown_section", subject: "limit:s9" }]);
  });

  it("breaks a requirement cycle by dropping its least confident edge", () => {
    const d = draft({
      prerequisites: [
        { from: "limit", to: "derivative", confidence: 0.5 },
        { from: "derivative", to: "limit", confidence: 0.9 },
      ],
    });
    const curriculum = expectCompiled(compileCurriculum(d, outline, policy));
    expect(curriculum.prerequisites.map((e) => `${e.from}->${e.to}`)).toEqual([
      "derivative->limit",
    ]);
    expect(curriculum.repairs).toEqual([{ code: "cycle_edge", subject: "limit->derivative" }]);
    expect(curriculum.path).toEqual(["limit", "derivative", "chain-rule"]);
  });
});

describe("compileCurriculum: edge pruning and caps", () => {
  it("removes unknown endpoints, self edges, weak edges and duplicates keeping the strongest", () => {
    const d = draft({
      prerequisites: [
        { from: "derivative", to: "ghost", confidence: 0.9 },
        { from: "limit", to: "limit", confidence: 0.9 },
        { from: "chain-rule", to: "limit", confidence: 0.1 },
        { from: "chain-rule", to: "limit", confidence: 0.6 },
        { from: "chain-rule", to: "limit", confidence: 0.5 },
      ],
    });
    const curriculum = expectCompiled(compileCurriculum(d, outline, policy));
    expect(curriculum.prerequisites).toEqual([
      { from: "chain-rule", to: "limit", confidence: 0.6 },
    ]);
    const codes = curriculum.repairs.map((r) => r.code).sort();
    expect(codes).toEqual([
      "duplicate_edge",
      "low_confidence_edge",
      "self_edge",
      "unknown_endpoint",
    ]);
  });

  it("caps the number of prerequisites, keeping the most confident", () => {
    const capped = compileCurriculum(draft(), outline, { ...policy, maxPrerequisites: 1 });
    const curriculum = expectCompiled(capped);
    expect(curriculum.prerequisites).toEqual([
      { from: "derivative", to: "limit", confidence: 0.9 },
    ]);
    expect(curriculum.repairs).toContainEqual({
      code: "edge_limit",
      subject: "chain-rule->derivative",
    });
  });
});

describe("repairCycles and placeNodes", () => {
  it("terminates on a three-node cycle and returns an acyclic placement", () => {
    const edges = [
      { from: "a", to: "b", confidence: 0.2 },
      { from: "b", to: "c", confidence: 0.9 },
      { from: "c", to: "a", confidence: 0.8 },
    ];
    const rank = new Map([
      ["a", 1],
      ["b", 2],
      ["c", 3],
    ]);
    const { edges: kept, dropped } = repairCycles(["a", "b", "c"], edges, rank);
    expect(dropped).toHaveLength(1);
    expect(placeNodes(["a", "b", "c"], kept, rank).blocked).toEqual([]);
  });

  it("property: any draft compiles to an acyclic path that respects every kept prerequisite", () => {
    const keys = ["k0", "k1", "k2", "k3", "k4", "k5"];
    const edgeArb = fc.record({
      from: fc.constantFrom(...keys),
      to: fc.constantFrom(...keys),
      confidence: fc.double({ min: 0, max: 1, noNaN: true }),
    });
    fc.assert(
      fc.property(fc.array(edgeArb, { maxLength: 25 }), (edges) => {
        const d = draft({ concepts: keys.map((k) => concept(k)), prerequisites: edges });
        const result = compileCurriculum(d, outline, policy);
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        const position = new Map(result.curriculum.path.map((key, i) => [key, i]));
        expect(position.size).toBe(keys.length);
        for (const edge of result.curriculum.prerequisites) {
          expect(position.get(edge.to)).toBeLessThan(position.get(edge.from) ?? -1);
        }
      }),
      { numRuns: 200 },
    );
  });
});

describe("diffCurricula", () => {
  it("reports added, removed and reordered elements", () => {
    const before = expectCompiled(compileCurriculum(draft(), outline, policy));
    const after = expectCompiled(
      compileCurriculum(
        draft({ concepts: [concept("limit"), concept("integral", ["s2"])], prerequisites: [] }),
        outline,
        policy,
      ),
    );
    const diff = diffCurricula(before, after);
    expect(diff.addedConcepts).toEqual(["integral"]);
    expect(diff.removedConcepts).toEqual(["derivative", "chain-rule"]);
    expect(diff.removedPrerequisites).toEqual(["chain-rule->derivative", "derivative->limit"]);
    expect(diff.pathChanged).toBe(true);
    expect(diffCurricula(before, before)).toEqual({
      addedConcepts: [],
      removedConcepts: [],
      addedPrerequisites: [],
      removedPrerequisites: [],
      pathChanged: false,
    });
  });
});

describe("compileInputHash", () => {
  it("hashes the goal and material versions, not their order or spacing", () => {
    const base = {
      goal: "Learn  calculus",
      materials: [
        { id: "m2", version: "v2" },
        { id: "m1", version: "v1" },
      ],
      outline: [
        { id: "m1#0", title: "Limits" },
        { id: "m1#1", title: "Derivatives" },
      ],
      existingKeys: ["limit", "derivative"],
    };
    expect(compileInputHash(base)).toBe(
      compileInputHash({
        ...base,
        goal: " Learn calculus ",
        materials: [
          { id: "m1", version: "v1" },
          { id: "m2", version: "v2" },
        ],
        existingKeys: ["derivative", "limit"],
      }),
    );
    expect(compileInputHash(base)).not.toBe(
      compileInputHash({
        ...base,
        materials: [
          { id: "m1", version: "v9" },
          { id: "m2", version: "v2" },
        ],
      }),
    );
  });

  it("hashes the outline it placed concepts into and the keys it was asked to reuse", () => {
    const base = {
      goal: "Learn calculus",
      materials: [{ id: "m1", version: "v1" }],
      outline: [{ id: "m1#0", title: "Limits" }],
      existingKeys: [],
    };
    expect(compileInputHash(base)).not.toBe(
      compileInputHash({ ...base, outline: [{ id: "m1#0", title: "Limits, revised" }] }),
    );
    expect(compileInputHash(base)).not.toBe(
      compileInputHash({
        ...base,
        outline: [
          { id: "m1#0", title: "Limits" },
          { id: "m1#1", title: "Derivatives" },
        ],
      }),
    );
    expect(compileInputHash(base)).not.toBe(compileInputHash({ ...base, existingKeys: ["limit"] }));
  });
});
