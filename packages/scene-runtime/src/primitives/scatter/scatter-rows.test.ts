import { describe, expect, it } from "vitest";
import { createContext } from "../../context.js";
import type { Props } from "../../props/read.js";
import { toSvgString, h } from "../../vdom/index.js";
import { scatter } from "./index.js";
import { FADED } from "./where.js";

const axes = {
  type: "axes",
  id: "ax",
  x: { range: [5, 100], scale: "log", ticks: [7, 13, 34, 70] },
  y: { range: [0, 10] },
};
const rows = {
  type: "scatter",
  id: "sc",
  on: "ax",
  tone: "ink",
  where: { key: "year", max: "$year" },
  points: [
    { x: 7, y: 2, year: 2022 },
    { x: 13, y: "$k + 1", year: 2023 },
    { x: 70, y: 9, year: 2024, label: "Paper B", info: "opposite sign", tone: "tension" },
  ],
};

const ctxWith = (params: Record<string, number>, props: Props = rows) =>
  createContext({
    model: { kind: "dataset", data: { x: [0], y: [0], runs: [{ x: 10, y: 3 }] }, checks: [] },
    props: [axes, props],
    params,
    width: 480,
    height: 260,
    reducedMotion: false,
  });

const svgOf = (props: Props, params: Record<string, number>): string =>
  toSvgString(h("svg", {}, scatter.render(props, ctxWith(params, props))));

describe("scatter rows", () => {
  it("reads object rows with expressions, labels, hover info and their own tone", () => {
    const svg = svgOf(rows, { year: 2024, k: 4 });
    expect(svg).toContain("Paper B");
    expect(svg).toContain("Paper B · opposite sign · (70, 9)");
    expect(svg).toContain("(13, 5)");
    expect(svg).toContain("--scene-tension");
    expect(svg).toContain("--scene-ink");
  });

  it("fades the points a param-bound `where` leaves out and counts only the kept ones", () => {
    const svg = svgOf(rows, { year: 2022, k: 4 });
    expect(svg.match(new RegExp(`opacity="${String(FADED)}"`, "g"))).toHaveLength(2);
    expect(scatter.derive(rows, ctxWith({ year: 2022, k: 4 }))).toMatchObject({
      count: 1,
      total: 3,
    });
    expect(scatter.derive(rows, ctxWith({ year: 2024, k: 4 }))).toMatchObject({
      count: 3,
      total: 3,
    });
  });

  it("reads rows from a model.data key", () => {
    const keyed = { type: "scatter", id: "sc", on: "ax", points: "model.runs" };
    expect(scatter.derive(keyed, ctxWith({}, keyed))).toEqual({ count: 1, total: 1 });
  });

  it("skips a row whose coordinate does not resolve", () => {
    const bad = { ...rows, where: undefined, points: [{ x: "nope(", y: 1 }, [10, 2]] };
    expect(scatter.derive(bad, ctxWith({}, bad))).toEqual({ count: 1, total: 1 });
  });
});
