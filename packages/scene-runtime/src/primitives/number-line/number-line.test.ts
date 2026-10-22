import type { SceneSpec } from "@aporia/core";
import { describe, expect, it } from "vitest";
import { buildLineFrame } from "../../frame/index.js";
import { renderScene } from "../../render.js";
import { displayProblems } from "../../scene/display.js";
import { toSvgString } from "../../vdom/index.js";

/** Opposite numbers: a and -a on a line, the arrow from 0 to a, and the dashed span between them. */
const lineSpec = (line: Record<string, unknown> = {}): SceneSpec => ({
  version: "1",
  model: {
    kind: "function",
    expr: "-x",
    domain: [-5, 5],
    params: { a: { range: [-5, 5], step: 0.5, init: 2 } },
    checks: [{ at: { x: 2 }, expect: { y: -2 }, tol: 1e-9 }],
  },
  primitives: [
    { type: "number-line", id: "nl", range: [-5, 5], label: "a", ...line },
    { type: "point", id: "p", at: { x: "$a" }, label: "a", on: "nl" },
    { type: "point", id: "q", at: { x: "-$a" }, label: "-a", on: "nl", tone: "accent" },
    { type: "vector", id: "v", origin: { x: 0 }, components: { x: "$a" }, label: "a", on: "nl" },
    { type: "segment", id: "s", from: { x: "-$a" }, to: { x: "$a" }, on: "nl", dashed: true },
  ],
  interaction: [{ id: "control", kind: "slider", sets: "a", label: "a" }],
  bindings: [{ param: "a", to: ["p.at", "q.at", "v.components", "s.from", "s.to"] }],
});

const SIZE = { width: 640, height: 360 };

const paint = (spec: SceneSpec, a = 2) => {
  const result = renderScene(spec, { params: { a }, ...SIZE });
  return { result, svg: toSvgString(result.tree) };
};

/** The cy of the circle drawn for point `id`. */
const dotY = (svg: string, id: string): number => {
  const group = new RegExp(`data-id="${id}"[^]*?<circle[^>]*cy="([-\\d.]+)"`).exec(svg);
  return Number(group?.[1]);
};

describe("number-line frame", () => {
  it("lays its range across the width on one line, with y in [-1, 1] as a band around it", () => {
    const frame = buildLineFrame({ type: "number-line", range: [-5, 5] }, 640, 200);
    expect(frame.line).toBe(true);
    expect(frame.px(-5)).toBe(frame.plot.left);
    expect(frame.px(5)).toBe(frame.plot.right);
    expect(frame.py(1)).toBe(frame.plot.top);
    expect(frame.py(-1)).toBe(frame.plot.bottom);
    expect(frame.py(0)).toBeLessThan(100);
    expect(frame.x.ticks).toEqual([-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5]);
  });

  it("asks for about `ticks` intervals, never more than the width has room for", () => {
    const few = buildLineFrame({ type: "number-line", range: [0, 100], ticks: 4 }, 640, 200);
    expect(few.x.ticks.length - 1).toBeLessThanOrEqual(4);
    const narrow = buildLineFrame({ type: "number-line", range: [0, 100], ticks: 20 }, 240, 200);
    expect(narrow.x.ticks.length - 1).toBeLessThanOrEqual(4);
  });

  it("rejects a reversed range and widens an empty one by a unit each side, as axes do", () => {
    expect(() => buildLineFrame({ type: "number-line", range: [5, -5] }, 640, 200)).toThrow();
    expect(buildLineFrame({ type: "number-line", range: [1, 1] }, 640, 200).x.range).toEqual([
      0, 2,
    ]);
  });
});

describe("number-line primitive", () => {
  it("draws the line, its ticks and caption, and the marks on it", () => {
    const { result, svg } = paint(lineSpec({ unit: "m" }));
    expect(result.degradation.rung).toBe("none");
    expect(result.degradation.replaced).toEqual([]);
    expect(svg).toContain('data-primitive="number-line"');
    expect(svg).toContain(">a (m)<");
    for (const mark of ["point", "vector", "segment"])
      expect(svg).toContain(`data-primitive="${mark}"`);
    expect(svg).not.toContain("marker");
  });

  it("puts a point without y on the line, wherever a sits", () => {
    const frame = buildLineFrame({ type: "number-line", range: [-5, 5] }, SIZE.width, SIZE.height);
    const { svg } = paint(lineSpec(), -3);
    expect(dotY(svg, "p")).toBeCloseTo(frame.py(0), 6);
    expect(dotY(svg, "q")).toBeCloseTo(frame.py(0), 6);
  });

  it("derives the span and the arrow along the line only", () => {
    const { result } = paint(lineSpec(), 1.5);
    expect(result.derived["s"]?.["slope"]).toBe(0);
    expect(result.derived["s"]?.["length"]).toBeCloseTo(3, 9);
    expect(result.derived["v"]?.["norm"]).toBeCloseTo(1.5, 9);
    expect(result.derived["v"]?.["angle"]).toBe(0);
  });

  it("describes its range, label and unit, and names the marks on it by x alone", () => {
    const { result } = paint(lineSpec({ unit: "m" }));
    expect(result.a11yText).toContain("Number line from -5 to 5 (a, m)");
    expect(result.a11yText).toContain("Point a at 2.");
    expect(result.a11yText).toContain("Segment from -2 to 2");
  });

  it("passes the display gate", () => {
    expect(displayProblems(lineSpec())).toEqual([]);
  });

  it("falls back instead of drawing when its range cannot be drawn", () => {
    const reversed = paint(lineSpec({ range: [5, -5] })).result;
    expect(reversed.degradation.rung).not.toBe("none");
    const spec = lineSpec();
    const withoutRange = { type: "number-line", id: "nl", label: "a" };
    const missing = paint({
      ...spec,
      primitives: [withoutRange, ...spec.primitives.slice(1)],
    }).result;
    expect(missing.degradation.rung).not.toBe("none");
  });
});
