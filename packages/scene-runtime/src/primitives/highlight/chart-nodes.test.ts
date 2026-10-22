import { describe, expect, it } from "vitest";
import type { Props } from "../../props/read.js";
import { draw } from "../text-structure.harness.js";
import { highlight } from "./index.js";

const axes = { type: "axes", id: "ax", x: { range: [0, 3] }, y: { range: [0, 10] } };
const bars = {
  type: "bar",
  id: "b",
  on: "ax",
  x: "name",
  y: "v",
  data: [
    { name: "a", v: 2 },
    { name: "b", v: 8 },
    { name: "c", v: 5 },
  ],
};
const dots = {
  type: "scatter",
  id: "sc",
  on: "ax",
  points: [
    { x: 1, y: 2, label: "7B" },
    { x: 2, y: 6, label: "70B" },
  ],
};
const grid = { type: "grid", id: "g", rows: 4, cols: 4 };
const lens = (target: string): Props => ({ type: "highlight", id: "h", target });

/** The x, y, width and height of the highlight's box. */
function boxOf(props: readonly Props[]): number[] {
  const { svg } = draw(highlight, props, props.length - 1);
  const match =
    /data-target="[^"]+"[^>]*>?[^]*?<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)"/.exec(
      svg,
    );
  return match ? match.slice(1, 5).map(Number) : [];
}

describe("highlight on chart parts", () => {
  it("rings one bar by index or by category, not the whole plot", () => {
    const byIndex = boxOf([axes, bars, lens("b.1")]);
    expect(byIndex).toEqual(boxOf([axes, bars, lens("b.b")]));
    const [, , width = 0, height = 0] = byIndex;
    const [, , plotWidth = 0] = boxOf([axes, bars, lens("b")]);
    expect(width).toBeLessThan(plotWidth / 2);
    expect(height).toBeGreaterThan(boxOf([axes, bars, lens("b.0")])[3] ?? 0);
  });

  it("rings one scatter dot by index or label", () => {
    const box = boxOf([axes, dots, lens("sc.1")]);
    expect(box).toEqual(boxOf([axes, dots, lens("sc.70B")]));
    expect(box[2]).toBe(16);
  });

  it("rings one grid cell named row,col", () => {
    const [x0 = 0, y0 = 0, w = 0] = boxOf([grid, lens("g.0,0")]);
    const [x1 = 0, y1 = 0] = boxOf([grid, lens("g.1,2")]);
    expect(x1 - x0).toBeCloseTo(2 * w, 6);
    expect(y1 - y0).toBeCloseTo(w, 6);
  });

  it("refuses a part that does not exist", () => {
    expect(() => boxOf([axes, bars, lens("b.9")])).toThrow("names no bar part");
    expect(() => boxOf([grid, lens("g.4,0")])).toThrow("names no grid part");
  });
});
