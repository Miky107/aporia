import { beforeAll, describe, expect, it } from "vitest";
import { loadAllRenderers } from "../renderers.js";
import { displayProblems, displayReport, type DisplayProblemCode } from "./display.js";
import { stopsOf } from "./sweep.js";

type Json = Record<string, unknown>;

const AXES = [
  {
    type: "axes",
    id: "ax",
    x: { range: [0, 90], label: "Angle" },
    y: { range: [0, 100], label: "Value" },
  },
];

/** A plot of one model curve driven by one slider; `expr` is what the curve draws and `y45` its value at x = 45. */
const plot = (expr: string, y45: number, primitives: Json[] = [], init = 30): Json => ({
  version: "2",
  model: {
    kind: "function",
    expr,
    domain: [0, 90],
    params: { a: { init, range: [0, 100], step: 1 } },
    checks: [{ at: { x: 45 }, expect: { y: y45 } }],
  },
  primitives: [...AXES, { type: "curve", id: "f", of: "model", on: "ax" }, ...primitives],
  interaction: [
    { kind: "slider", id: "i-a", label: "Amount", sets: "a", range: [0, 100], step: 1 },
  ],
});

const codes = (input: unknown): DisplayProblemCode[] => [
  ...new Set(displayProblems(input).map((p) => p.code)),
];

beforeAll(async () => {
  await loadAllRenderers();
});

describe("a plot that shows no variation", () => {
  it("rejects a curve that is constant across its axis, whatever the param", () => {
    const found = displayProblems(plot("$a", 30));
    expect(found.map((p) => p.code)).toContain("flat_series");
    expect(found.find((p) => p.code === "flat_series")?.message).toContain("never uses x");
  });

  it("passes a curve the param only reshapes, and one that starts flat but varies once the control moves", () => {
    expect(codes(plot("$a * x / 100 + x / 2", 36))).not.toContain("flat_series");
    expect(codes(plot("$a * x / 100", 0, [], 0))).not.toContain("flat_series");
  });

  it("passes a flat reference line drawn beside a curve that varies", () => {
    const line = { type: "curve", id: "limit", of: "60", on: "ax" };
    expect(codes(plot("$a * x / 100 + x / 2", 36, [line]))).not.toContain("flat_series");
  });
});

describe("a control that does nothing", () => {
  const readout = {
    type: "label-readout",
    id: "r",
    value: "$k * 0 + 5",
    label: "Level",
    corner: "top-left",
  };

  const idle = (): Json => {
    const spec = plot("x / 2", 22.5, [readout]) as { model: { params: Json } };
    spec.model.params["k"] = { init: 0, range: [0, 1], step: 0.1 };
    return {
      ...spec,
      interaction: [
        { kind: "slider", id: "i-k", label: "Gain", sets: "k", range: [0, 1], step: 0.1 },
      ],
    };
  };

  it("rejects a control whose whole range paints the same figure", () => {
    const found = displayProblems(idle());
    expect(found.map((p) => p.code)).toContain("dead_control");
    expect(found.find((p) => p.code === "dead_control")?.message).toContain("$k");
  });

  it("passes a control that moves the curve", () => {
    expect(codes(plot("$a * x / 100 + x / 2", 36))).not.toContain("dead_control");
  });
});

describe("a control whose effect is motion", () => {
  /** `bound` wires the slider to the flow's strength; without it the slider is read only by a readout that never changes. */
  const flow = (bound: boolean): Json => ({
    version: "2",
    model: {
      kind: "function",
      expr: "x",
      domain: [-2, 2],
      params: { s: { init: 1, range: [0, 3], step: 0.5 } },
      checks: [{ at: { x: 0 }, expect: { y: 0 }, tol: 1e-9 }],
    },
    primitives: [
      {
        type: "axes",
        id: "ax",
        x: { range: [-2, 2], label: "x" },
        y: { range: [-2, 2], label: "y" },
      },
      {
        type: "particle-flow",
        id: "pf",
        on: "ax",
        field: "rotation",
        count: 40,
        strength: bound ? "$s" : 1,
        seed: 1,
      },
      ...(bound
        ? []
        : [
            {
              type: "label-readout",
              id: "r",
              value: "$s * 0 + 5",
              label: "Level",
              corner: "top-left",
            },
          ]),
    ],
    interaction: [
      {
        kind: "slider",
        id: "i-s",
        label: "Rotation strength",
        sets: "s",
        range: [0, 3],
        step: 0.5,
      },
    ],
    ...(bound ? { bindings: [{ param: "s", to: ["pf.strength"] }] } : {}),
  });

  it("is not called dead for drawing nothing different when reduced motion is on", () => {
    const report = displayReport(flow(true));
    expect(report.sweep?.dead).toEqual([]);
    expect(report.problems.map((p) => p.code)).not.toContain("dead_control");
  });

  it("is still dead when it changes nothing with motion either", () => {
    expect(displayReport(flow(false)).sweep?.dead).toEqual(["s"]);
  });
});

const ROWS = Array.from({ length: 24 }, (_, i) => ({ k: `key${String(i)}`, v: i }));

const tables = (rows: unknown[]): Json => ({
  version: "2",
  model: { kind: "custom", params: {}, checks: [{ invariant: "1 >= 0" }] },
  primitives: [
    {
      type: "table",
      id: "t",
      columns: [
        { key: "k", label: "Key" },
        { key: "v", label: "Value" },
      ],
      rows,
    },
  ],
});

describe("a table that does not fit", () => {
  it("rejects a table that silently stops before its last row, and passes one that fits", () => {
    const found = displayProblems(tables(ROWS));
    expect(found.map((p) => p.code)).toContain("table_cut");
    expect(found.find((p) => p.code === "table_cut")?.message).toMatch(/table t .*\b8 rows/);
    expect(codes(tables(ROWS.slice(0, 6)))).not.toContain("table_cut");
  });
});

describe("the sweep of a figure", () => {
  it("lists what a control changes, and the controls that change nothing", () => {
    const report = displayReport(
      plot("$a * x / 100 + x / 2", 36, [
        { type: "point", id: "p", at: { x: "$a / 2", y: 20 }, label: "Probe", on: "ax" },
      ]),
    );
    expect(report.sweep?.interactive).toBe(true);
    expect(report.sweep?.changing).toContain("Probe");
    expect(report.sweep?.dead).toEqual([]);
    expect(report.sweep?.texts).toContain("Probe");
  });

  it("is not interactive without a control, and absent for a figure that cannot be drawn", () => {
    expect(displayReport(tables(ROWS.slice(0, 2))).sweep?.interactive).toBe(false);
    expect(displayReport({ version: "2" }).sweep).toBeUndefined();
  });
});

describe("a control that breaks the figure", () => {
  const rectangles = (low: number): Json => {
    const spec = plot(
      "x / 2",
      22.5,
      [{ type: "area", id: "sum", under: "f", method: "left", n: "$a", on: "ax" }],
      5,
    ) as {
      model: { params: Record<string, unknown> };
      interaction: Json[];
    };
    spec.model.params["a"] = { init: 5, range: [low, 20], step: 1 };
    return {
      ...spec,
      interaction: [
        { kind: "slider", id: "i-a", label: "Amount", sets: "a", range: [low, 20], step: 1 },
      ],
    };
  };

  it("rejects a range that reaches a value the figure cannot be drawn at, naming the value", () => {
    const found = displayProblems(rectangles(0));
    expect(found.find((p) => p.code === "degraded")?.message).toMatch(/\$a to 0\b/);
  });

  it("passes the same figure over a range it can be drawn across", () => {
    expect(codes(rectangles(1))).not.toContain("degraded");
  });
});

describe("the stops a control is probed at", () => {
  it("sit on the control's steps, so an integer-only part is never drawn at a fraction", () => {
    const stops = (min: number, max: number, step: number) =>
      stopsOf({
        id: "c",
        kind: "slider",
        param: "n",
        label: "",
        min,
        max,
        step,
        values: [],
        init: min,
        playable: false,
      });
    expect(stops(1, 64, 1)).toEqual([1, 17, 33, 48, 64]);
    expect(stops(0, 1, 0.25)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(stops(0, 10, 10)).toEqual([0, 10]);
  });
});

it("recognizes native gesture dependencies when the stage uses a bare parameter", () => {
  const spec = {
    version: "2",
    model: {
      kind: "custom",
      params: { p: { init: 60, range: [0, 240], owner: "reader" } },
      checks: [{ invariant: "1 == 1" }],
    },
    primitives: [
      {
        id: "s",
        type: "stage",
        composition: {
          nodes: [
            {
              id: "point",
              kind: "circle",
              x: "p",
              y: 170,
              radius: 12,
              label: "Position",
              drag: { x: "p" },
            },
          ],
        },
      },
    ],
  };
  const report = displayReport(spec);
  expect(report.sweep?.dead).toEqual([]);
  expect(report.problems.map((p) => p.code)).not.toContain("dead_control");
});
