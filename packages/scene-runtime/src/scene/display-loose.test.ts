import { beforeAll, describe, expect, it } from "vitest";
import { loadAllRenderers } from "../renderers.js";
import { displayReport } from "./display.js";

type Json = Record<string, unknown>;

/** Two rods that touch at the fixed rod's right end; the moving rod turns on a joint whose pivot the caller chooses. */
const figure = (joint: Json, rider: Json = {}): Json => ({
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
          ...rider,
        },
      ],
      joints: [{ id: "elbow", kind: "rotate", value: "$angle", min: 0, max: 90, ...joint }],
    },
  ],
  interaction: [
    { kind: "slider", id: "i-angle", label: "Bend", sets: "angle", range: [0, 90], step: 1 },
  ],
});

/** The figure with a ligament drawn from the fixed rod to a point `to` on the swinging rod's side, the swinging rod's joint unset on it. */
const withBand = (to: [number, number], band: Json = {}): Json => {
  const spec = figure({});
  const assembly = (spec["primitives"] as { pieces: Json[] }[])[0];
  assembly?.pieces.push({
    id: "lig",
    label: "Ligament",
    material: "fiber",
    shape: "band",
    from: [50, 50],
    to,
    width: 2,
    ...band,
  });
  return spec;
};

beforeAll(async () => {
  await loadAllRenderers();
});

describe("joints that come apart as they turn", () => {
  it("names a joint pinned to the wrong end of the piece it connects", () => {
    const report = displayReport(figure({ pivotAt: "base.from", pivot: [20, 50] }));
    expect(report.loose).toEqual(["arm.elbow"]);
  });

  it("lets pass a joint pinned to the end the pieces touch at, and one left for the runtime to centre", () => {
    expect(displayReport(figure({ pivotAt: "base.to", pivot: [80, 50] })).loose).toEqual([]);
    expect(displayReport(figure({ pivot: [60, 90] })).loose).toEqual([]);
  });

  it("is not a reason to omit the figure: the display gate reports it apart from its problems", () => {
    const report = displayReport(figure({ pivotAt: "base.from", pivot: [20, 50] }));
    expect(report.problems.map((p) => p.code)).not.toContain("degraded");
    expect(report.sweep?.interactive).toBe(true);
  });

  it("reports nothing for a figure that is not an assembly, or that cannot be drawn", () => {
    const plain = { ...figure({}), primitives: [] };
    expect(displayReport(plain).loose).toEqual([]);
    expect(displayReport({ not: "a spec" }).loose).toEqual([]);
  });
});

describe("joints that turn nothing", () => {
  it("names a joint no piece rides, and none for a joint set on the piece that swings", () => {
    expect(displayReport(figure({}, { joint: undefined })).idle).toEqual(["arm.elbow"]);
    expect(displayReport(figure({})).idle).toEqual([]);
  });

  it("counts a joint as ridden when a joint chained to it carries a piece", () => {
    const chained = figure({}, { joint: "wrist" });
    const assembly = (chained["primitives"] as { joints: Json[] }[])[0];
    assembly?.joints.push({
      id: "wrist",
      kind: "rotate",
      value: "$angle",
      min: 0,
      max: 90,
      parent: "elbow",
    });
    expect(displayReport(chained).idle).toEqual([]);
  });

  it("is not a reason to omit the figure, and reports nothing for what is not an assembly", () => {
    const report = displayReport(figure({}, { joint: undefined }));
    expect(report.problems.map((p) => p.code)).not.toContain("degraded");
    expect(displayReport({ ...figure({}), primitives: [] }).idle).toEqual([]);
    expect(displayReport({ not: "a spec" }).idle).toEqual([]);
  });
});

describe("bands left behind as the pieces turn", () => {
  it("names a band whose end lay too far off the rod it holds to turn with it", () => {
    expect(displayReport(withBand([89, 58])).stranded).toEqual(["arm.lig"]);
  });

  it("lets pass a band on the rod, and one the composer fastened to its joint", () => {
    expect(displayReport(withBand([89, 51])).stranded).toEqual([]);
    expect(displayReport(withBand([89, 58], { toJoint: "elbow" })).stranded).toEqual([]);
  });

  it("is not a reason to omit the figure, and reports nothing for what is not an assembly", () => {
    const report = displayReport(withBand([89, 58]));
    expect(report.problems.map((p) => p.code)).not.toContain("degraded");
    expect(displayReport({ ...figure({}), primitives: [] }).stranded).toEqual([]);
    expect(displayReport({ not: "a spec" }).stranded).toEqual([]);
  });
});
