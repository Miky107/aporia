import { beforeAll, describe, expect, it } from "vitest";
import { createContext } from "../../context.js";
import { loadAllRenderers } from "../../renderers.js";
import { createSceneInstance } from "../../scene/instance.js";
import { displayProblems } from "../../scene/display.js";
import type { Props } from "../../props/read.js";
import { toSvgString, type VNode } from "../../vdom/index.js";
import { keptIndices, thinningStep, valueText } from "./labels.js";
import { bar } from "./index.js";
import { DEFAULT_LOCALE } from "../../i18n/locale.js";

type Json = Record<string, unknown>;

const scene = (axes: Json, chart: Json, params: Json = {}): Json => ({
  version: "2",
  model: { kind: "dataset", data: { x: [0], y: [0] }, params, checks: [] },
  primitives: [
    { type: "axes", id: "ax", ...axes },
    { on: "ax", ...chart, type: "bar", id: "b" },
  ],
});

const svgOf = (spec: Json): string =>
  toSvgString(createSceneInstance(spec, { width: 480, height: 260 }).tree);
const rects = (svg: string): string[] =>
  [...svg.matchAll(/<rect [^>]*fill="([^"]+)"/g)].map((m) => m[1] ?? "");

const signed = {
  orient: "horizontal",
  values: true,
  x: "name",
  y: "v",
  data: [
    { name: "Scaling helps", v: 34 },
    { name: "Scaling hurts", v: -12, tone: "tension" },
  ],
};

beforeAll(async () => {
  await loadAllRenderers();
});

describe("bar shapes", () => {
  it("draws horizontal bars from the zero line, with per-row tone and signed values", () => {
    const svg = svgOf(scene({ x: { range: [-20, 40], unit: "%" }, y: { range: [0, 1] } }, signed));
    expect(rects(svg).some((fill) => fill.includes("tension"))).toBe(true);
    expect(rects(svg).some((fill) => fill.includes("ink"))).toBe(true);
    expect(svg).toContain("+34 %");
    expect(svg).toContain("-12 %");
    expect(svg).toContain("Scaling helps");
  });

  it("puts category names where the numeric ticks were", () => {
    const vertical = svgOf(
      scene(
        { x: { range: [0, 3] }, y: { range: [0, 6] } },
        {
          x: "c",
          y: "n",
          data: [
            { c: "Oak", n: 5 },
            { c: "Elm", n: 2 },
          ],
        },
      ),
    );
    expect(vertical).toContain("Oak");
    expect(vertical).not.toMatch(/>2\.5</);
    expect(vertical).toMatch(/>6</);
  });

  it("computes values from params and derived expressions", () => {
    const spec = scene(
      { x: { range: [0, 2] }, y: { range: [0, 10] } },
      {
        x: "c",
        y: "n",
        data: [
          { c: "a", n: "$k * 2" },
          { c: "b", n: 1 },
        ],
      },
      { k: { init: 3, range: [0, 5] } },
    );
    expect(svgOf(spec)).toContain("a: 6");
  });

  it("grows from the low end of a log axis and skips values the log axis cannot place", () => {
    const spec = scene(
      { x: { range: [0, 3] }, y: { range: [1, 1000], scale: "log" } },
      {
        x: "c",
        y: "n",
        data: [
          { c: "a", n: 100 },
          { c: "b", n: 0 },
          { c: "c", n: 10 },
        ],
      },
    );
    const svg = svgOf(spec);
    expect(svg).not.toContain("NaN");
    expect(rects(svg)).toHaveLength(2);
  });
});

describe("bar labels and values", () => {
  it("thins colliding names to every k-th, keeping the first and the last, and the validator agrees", () => {
    const data = Array.from({ length: 24 }, (_, i) => ({
      c: `topic ${String(i + 1)}`,
      n: (i % 5) + 1,
    }));
    const spec = scene({ x: { range: [0, 24] }, y: { range: [0, 6] } }, { x: "c", y: "n", data });
    const svg = svgOf(spec);
    expect(svg).toContain("topic 1<");
    expect(svg).toContain("topic 24<");
    expect(displayProblems(spec).filter((p) => p.code === "text_overlap")).toEqual([]);
  });

  it("keeps the first and last index and never lets them touch", () => {
    expect(keptIndices(24, 5)).toEqual([0, 5, 10, 15, 23]);
    expect(keptIndices(10, 3)).toEqual([0, 3, 6, 9]);
    expect(keptIndices(3, 1)).toEqual([0, 1, 2]);
    expect(thinningStep(["a", "b"], 100)).toBe(1);
  });

  it("formats values with the axis unit and a sign only when asked", () => {
    expect(valueText(0.5, false, undefined, DEFAULT_LOCALE)).toBe("0.5");
    expect(valueText(3, true, "m/s", DEFAULT_LOCALE)).toBe("+3 m/s");
    expect(valueText(3, true, "kilograms", DEFAULT_LOCALE)).toBe("+3");
  });

  it("keeps old string-keyed data working", () => {
    const props: Props[] = [
      { type: "axes", id: "ax", x: { range: [0, 2] }, y: { range: [0, 4] } },
      { type: "bar", id: "b", on: "ax", data: "rows", x: "c", y: "n" },
    ];
    const ctx = createContext({
      model: { kind: "dataset", data: { rows: [{ c: "a", n: 1 }] }, checks: [] },
      props,
      params: {},
      width: 480,
      height: 220,
      reducedMotion: false,
    });
    const nodes: VNode[] = bar.render(props[1] ?? {}, ctx);
    expect(nodes).toHaveLength(1);
  });
});
