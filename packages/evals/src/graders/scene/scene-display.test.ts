import { functionSpec } from "@aporia/tutor/testing";
import { describe, expect, it } from "vitest";
import { gradeSceneDisplay } from "./scene-display";

type Json = Record<string, unknown>;

const CEILING = "Show how a price ceiling creates a shortage between the supply and demand curves";

const grade = (spec: unknown, input: Json = {}, oracle?: Json) =>
  gradeSceneDisplay(
    undefined,
    { title: "A figure", spec },
    { input, ...(oracle === undefined ? {} : { oracle }) },
  );

/** A plot of one model curve driven by one slider; `expr` is what the curve draws and `y45` its value at x = 45. */
const plot = (expr: string, y45: number): Json => ({
  version: "2",
  model: {
    kind: "function",
    expr,
    domain: [0, 90],
    params: { a: { init: 30, range: [0, 100], step: 1 } },
    checks: [{ at: { x: 45 }, expect: { y: y45 } }],
  },
  primitives: [
    {
      type: "axes",
      id: "ax",
      x: { range: [0, 90], label: "Angle" },
      y: { range: [0, 100], label: "Value" },
    },
    { type: "curve", id: "f", of: "model", on: "ax" },
  ],
  interaction: [
    { kind: "slider", id: "i-a", label: "Amount", sets: "a", range: [0, 100], step: 1 },
  ],
});

/** Two rods that touch at the fixed rod's right end; `pivotAt` says which end the moving rod turns on. */
const arm = (pivotAt: string, pivot: [number, number]): Json => ({
  version: "2",
  model: {
    kind: "custom",
    params: { angle: { init: 20, range: [0, 90], step: 1 } },
    checks: [{ invariant: "angle >= 0" }],
  },
  primitives: [
    {
      type: "assembly",
      id: "arm",
      pieces: [
        {
          id: "base",
          label: "Base rod",
          material: "bone",
          shape: "capsule",
          from: [20, 50],
          to: [80, 50],
          width: 14,
        },
        {
          id: "swing",
          label: "Swinging rod",
          material: "bone",
          shape: "capsule",
          from: [82, 50],
          to: [95, 50],
          width: 8,
          joint: "elbow",
        },
      ],
      joints: [{ id: "elbow", kind: "rotate", value: "$angle", min: 0, max: 90, pivotAt, pivot }],
    },
  ],
  interaction: [
    { kind: "slider", id: "i-angle", label: "Bend", sets: "angle", range: [0, 90], step: 1 },
  ],
});

const STAGES = ["build", "probe", "result"];

/** One table per stage in a column of regions, each with `rows` rows. */
const stack = (rows: number, stages: readonly string[] = STAGES): Json => {
  const rowsOf = (stage: string): Json[] =>
    Array.from({ length: rows }, (_, i) => ({
      key: `${stage} ${String(i + 1)}`,
      value: String(i + 1),
    }));
  return {
    version: "2",
    model: {
      kind: "dataset",
      data: { rows: [{ key: "a", value: "1" }] },
      checks: [{ invariant: "2 > 1" }],
    },
    primitives: stages.map((stage) => ({
      type: "table",
      id: `t_${stage}`,
      columns: [
        { key: "key", label: "Row" },
        { key: "value", label: "Value" },
      ],
      rows: rowsOf(stage),
    })),
    layout: { regions: stages.map((id) => ({ id, primitives: [`t_${id}`] })), arrange: "column" },
  };
};

describe("scene-display: a figure the controls only decorate", () => {
  it("fails a sound figure whose controls move nothing the request names", () => {
    const result = grade(functionSpec(), { intent: CEILING, lang: "en" });
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toEqual(["display.thin"]);
    expect(result.details).toContain("shortage");
  });

  it("passes the same figure for a request about what its control moves, and without a request to compare", () => {
    expect(
      grade(functionSpec(), { intent: "Rectangles approximating areas", lang: "en" }).pass,
    ).toBe(true);
    expect(grade(functionSpec()).pass).toBe(true);
  });
});

describe("scene-display: a plot that shows no variation", () => {
  it("fails a curve that is constant across its own axis", () => {
    const result = grade(plot("$a", 30));
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toEqual(["display.flat_series"]);
  });

  it("passes a curve the control reshapes along the axis", () => {
    expect(grade(plot("$a * x / 100 + x / 2", 36)).pass).toBe(true);
  });
});

describe("scene-display: pieces that come apart", () => {
  it("fails a joint pinned to the end the pieces do not touch at", () => {
    const result = grade(arm("base.from", [20, 50]));
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toEqual(["display.detached"]);
  });

  it("passes the joint pinned where they meet", () => {
    expect(grade(arm("base.to", [80, 50])).pass).toBe(true);
  });
});

describe("scene-display: a layout of several regions", () => {
  it("passes three tables stacked in three regions and counts them against minRegions", () => {
    expect(grade(stack(3), {}, { minRegions: 3 }).pass).toBe(true);
    const short = grade(stack(3), {}, { minRegions: 4 });
    expect(short.pass).toBe(false);
    expect(short.ruleIds).toEqual(["scene.layout"]);
  });

  it("fails a stack whose tables would be cut off by their region", () => {
    const result = grade(stack(9));
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toEqual(["display.table_cut"]);
  });

  it("fails a layout that has fewer regions than the case asks for", () => {
    expect(grade(stack(3, STAGES.slice(0, 2)), {}, { minRegions: 3 }).ruleIds).toEqual([
      "scene.layout",
    ]);
  });
});

describe("scene-display: what is not a figure", () => {
  it("reports scene.missing for output that is not a scene, and rejects a malformed oracle", () => {
    expect(gradeSceneDisplay(undefined, { say: "hello" }).ruleIds).toEqual(["scene.missing"]);
    const bad = grade(functionSpec(), {}, { minRegions: "three" });
    expect(bad.pass).toBe(false);
    expect(bad.details).toContain("minRegions");
  });

  it("names a figure that cannot be shown at all", () => {
    const broken = {
      ...functionSpec(),
      primitives: [...functionSpec().primitives, { type: "hologram", id: "h" }],
    };
    const result = grade(broken);
    expect(result.pass).toBe(false);
    expect(result.ruleIds).toContain("scene.undisplayable");
  });
});
