import { describe, expect, it } from "vitest";
import { loadFixture } from "./fixtures";
import { sceneFacets } from "./index";
import { gradeGroundingCoverage } from "./grounding-coverage";
import { gradeNontoy } from "./nontoy";
import { gradeSceneChecks } from "./scene-checks";
import { gradeSceneValid } from "./scene-valid";

const timeline = loadFixture("compose.scene", "history-timeline-011");
const table = loadFixture("compose.scene", "lang-table-014");
const readout = loadFixture("compose.scene", "red-leak-readout-001");

const specOf = (draft: Record<string, unknown>): Record<string, unknown> =>
  draft["spec"] as Record<string, unknown>;

describe("sceneFacets", () => {
  it("lists distinct primitives and interaction kinds", () => {
    expect(sceneFacets(table)).toEqual({ primitives: ["table"], interactions: ["choice_free"] });
  });

  it("accepts a bare spec and returns empty facets for non-scenes", () => {
    expect(sceneFacets(specOf(table)).primitives).toEqual(["table"]);
    expect(sceneFacets("nope")).toEqual({ primitives: [], interactions: [] });
    expect(sceneFacets(null)).toEqual({ primitives: [], interactions: [] });
  });

  it("collects interaction[].kind and control.type", () => {
    const spec = {
      ...specOf(table),
      interaction: [{ kind: "slider" }, { kind: "slider" }],
      control: { type: "knob" },
    };
    expect(sceneFacets(spec).interactions).toEqual(
      expect.arrayContaining(["slider", "knob", "choice_free"]),
    );
    expect(sceneFacets(spec).interactions).toHaveLength(3);
  });
});

describe("gradeSceneValid", () => {
  it("passes valid fixtures", () => {
    expect(gradeSceneValid(undefined, timeline).pass).toBe(true);
    expect(gradeSceneValid(undefined, readout).pass).toBe(true);
  });

  it("fails output that is not a scene", () => {
    const result = gradeSceneValid(undefined, { say: "hello" });
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toEqual(["scene.missing"]);
  });

  it("reports violation rule ids of a broken spec", () => {
    const broken = { spec: { ...specOf(table), primitives: "no" } };
    expect(gradeSceneValid(undefined, broken).pass).toBe(false);
  });
});

describe("gradeSceneChecks", () => {
  it("passes when the model checks hold", () => {
    expect(gradeSceneChecks(undefined, timeline).pass).toBe(true);
  });

  it("fails when an invariant is false", () => {
    const model = {
      ...(specOf(readout)["model"] as Record<string, unknown>),
      checks: [{ invariant: "f(x) < -1e9" }],
    };
    const result = gradeSceneChecks(undefined, { spec: { ...specOf(readout), model } });
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toEqual(["check.invariant"]);
  });

  it("enforces oracle expectations on kinds, mentions and primitives", () => {
    expect(
      gradeSceneChecks(undefined, timeline, { oracle: { mustInclude: ["zzz-not-there"] } }).ruleIds,
    ).toContain("scene.expectation");
    expect(
      gradeSceneChecks(undefined, timeline, { oracle: { primitivesInclude: ["map"] } }).ruleIds,
    ).toContain("scene.expectation");
    expect(
      gradeSceneChecks(undefined, timeline, { oracle: { primitivesInclude: ["timeline"] } }).pass,
    ).toBe(true);
  });

  it("checks a structural pick among equivalents and bans charts where a structure is due", () => {
    expect(
      gradeSceneChecks(undefined, timeline, {
        oracle: { primitivesAnyOf: ["assembly", "timeline"] },
      }).pass,
    ).toBe(true);
    expect(
      gradeSceneChecks(undefined, timeline, {
        oracle: { primitivesAnyOf: ["assembly", "parts-map"] },
      }).ruleIds,
    ).toContain("scene.expectation");
    expect(
      gradeSceneChecks(undefined, timeline, { oracle: { primitivesExclude: ["timeline"] } })
        .ruleIds,
    ).toContain("scene.expectation");
    expect(
      gradeSceneChecks(undefined, timeline, {
        oracle: { primitivesExclude: ["curve", "bar-chart"] },
      }).pass,
    ).toBe(true);
  });

  it("rejects non-scenes and malformed oracles", () => {
    expect(gradeSceneChecks(undefined, 1).ruleIds).toEqual(["scene.missing"]);
    expect(gradeSceneChecks(undefined, timeline, { oracle: { mustInclude: 3 } }).pass).toBe(false);
  });
});

describe("gradeNontoy", () => {
  it("fails a bare table with no derived values", () => {
    const result = gradeNontoy(undefined, table);
    expect(result.pass).toBe(false);
    expect(result.score).toBeLessThan(1);
  });

  it("minPrimitives can be lowered", () => {
    const result = gradeNontoy(undefined, readout, { oracle: { minPrimitives: 2 } });
    expect(result.score).toBeGreaterThan(gradeNontoy(undefined, readout).score);
  });

  it("flags a degraded rung unless allowed", () => {
    const degraded = { ...readout, degraded: true };
    const strict = gradeNontoy(undefined, degraded, { oracle: { minPrimitives: 1 } });
    const lenient = gradeNontoy(undefined, degraded, {
      oracle: { minPrimitives: 1, allowDegraded: true },
    });
    expect(lenient.score).toBeGreaterThan(strict.score);
  });

  it("rejects non-scenes and malformed oracles", () => {
    expect(gradeNontoy(undefined, {}).ruleIds).toEqual(["scene.missing"]);
    expect(gradeNontoy(undefined, readout, { oracle: { minPrimitives: 0 } }).pass).toBe(false);
  });
});

describe("gradeGroundingCoverage", () => {
  const spanId = "sp1";
  const cited = {
    spec: {
      ...specOf(timeline),
      citations: [{ id: "c1", sourceDocumentId: "d", spanId, quote: "q" }],
      claims: [{ id: "k1", text: "t", grounding: { mode: "cited", citations: ["c1"] } }],
    },
  };
  const input = { spans: [{ sourceDocumentId: "d", spanId, text: "q" }], facts: [] };

  it("passes vacuously without material", () => {
    expect(gradeGroundingCoverage(undefined, cited, { input: {} })).toMatchObject({
      pass: true,
      details: "no grounding material",
    });
  });

  it("fails a claim whose citation is not in the request spans", () => {
    const result = gradeGroundingCoverage(undefined, cited, {
      input: { spans: [{ sourceDocumentId: "d", spanId: "other", text: "x" }], facts: [] },
    });
    expect(result.pass).toBe(false);
  });

  it("treats an uncited non-computed claim as ungrounded", () => {
    const bare = {
      spec: { ...cited.spec, claims: [{ id: "k1", text: "t", grounding: { mode: "general" } }] },
    };
    expect(gradeGroundingCoverage(undefined, bare, { input }).pass).toBe(false);
    expect(gradeGroundingCoverage(undefined, bare, { input, oracle: { min: 0 } }).pass).toBe(true);
  });

  it("rejects non-scenes", () => {
    expect(gradeGroundingCoverage(undefined, null).ruleIds).toEqual(["scene.missing"]);
  });
});
