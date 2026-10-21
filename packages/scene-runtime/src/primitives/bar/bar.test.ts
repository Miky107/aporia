import { describe, expect, it } from "vitest";
import type { Frame } from "../../frame/index.js";
import type { Props } from "../../props/read.js";
import { h, toSvgString, type VNode } from "../../vdom/index.js";
import { contextFor, outOfBounds } from "../text-structure.harness.js";
import { tableFallback } from "./degrade.js";
import { bar } from "./index.js";

const W = 480;
const H = 220;
const axes = { type: "axes", id: "ax", x: { range: [0, 3] }, y: { range: [0, 6] } };
const data = {
  counts: [
    { label: "Oak", n: 5 },
    { label: "Pine", n: 3 },
    { label: "Elm", n: 2 },
  ],
};
const chart = { type: "bar", id: "b", data: "counts", x: "label", y: "n", on: "ax" };
const scene: readonly Props[] = [axes, chart];

/** Paints `target` against `scene`, with `source` as `model.data`. */
function paint(
  props: readonly Props[],
  target: Props,
  source: Record<string, unknown>,
): { nodes: VNode[]; svg: string } {
  const nodes = bar.render(target, contextFor(props, W, H, source));
  return {
    nodes,
    svg: toSvgString(
      h(
        "svg",
        {
          xmlns: "http://www.w3.org/2000/svg",
          width: W,
          height: H,
          viewBox: `0 0 ${String(W)} ${String(H)}`,
        },
        nodes,
      ),
    ),
  };
}

interface Box {
  readonly x: number;
  readonly w: number;
  readonly h: number;
}

const num = (value: unknown): number => (typeof value === "number" ? value : Number.NaN);

/** The rect of every bar group, in drawing order. */
function barBoxes(nodes: readonly VNode[]): Box[] {
  const groups = nodes.flatMap((n) => n.children.filter((c): c is VNode => typeof c !== "string"));
  return groups
    .filter((g) => /^bar\d+$/.test(String(g.attrs["data-key"])))
    .map((g) => {
      const rect = g.children.find((c): c is VNode => typeof c !== "string" && c.tag === "rect");
      return {
        x: num(rect?.attrs["x"]),
        w: num(rect?.attrs["width"]),
        h: num(rect?.attrs["height"]),
      };
    });
}

const withinPlot = (box: Box, frame: Frame | undefined): boolean =>
  frame !== undefined &&
  box.x >= frame.plot.left - 0.01 &&
  box.x + box.w <= frame.plot.right + 0.01;

describe("bar", () => {
  it("matches the golden", async () => {
    await expect(paint(scene, chart, data).svg).toMatchFileSnapshot("__golden__/bar.svg");
  });

  it("derives the total of the values", () => {
    const ctx = contextFor(scene, W, H, data);
    expect(bar.derive(chart, ctx)).toEqual({ total: 10 });
  });

  it("describes the count and the largest bar with the catalog template", () => {
    const ctx = contextFor(scene, W, H, data);
    expect(bar.describe(chart, bar.derive(chart, ctx), ctx)).toBe("3 bars, the largest Oak with 5");
  });

  it("draws one bar per row, side by side, inside the plot", () => {
    const { nodes } = paint(scene, chart, data);
    const boxes = barBoxes(nodes);
    const frame = contextFor(scene, W, H, data).frame;
    expect(boxes).toHaveLength(3);
    expect(boxes.every((b) => withinPlot(b, frame))).toBe(true);
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x).toBe(true);
    }
    expect(nodes.flatMap((n) => outOfBounds(n, W, H))).toEqual([]);
  });

  it("draws negative values below the zero baseline with non-negative heights", () => {
    const signed = { ...chart, data: "signed" };
    const { nodes, svg } = paint([axes, signed], signed, {
      signed: [
        { label: "up", n: 4 },
        { label: "down", n: -2 },
      ],
    });
    expect(svg).not.toContain("NaN");
    expect(barBoxes(nodes).every((b) => b.h >= 0)).toBe(true);
  });

  it("throws when a value is not a finite number", () => {
    expect(() => paint(scene, chart, { counts: [{ label: "A", n: "five" }] })).toThrow(
      /finite number/,
    );
  });

  it("needs an axes frame", () => {
    expect(() => paint([chart], chart, data)).toThrow(/needs an axes frame/);
  });

  it("degrades to a table with one row per bar", () => {
    const table = tableFallback(chart, contextFor(scene, W, H, data));
    expect(table["type"]).toBe("table");
    expect(table["rows"]).toEqual([
      { label: "Oak", value: 5 },
      { label: "Pine", value: 3 },
      { label: "Elm", value: 2 },
    ]);
    expect((table["columns"] as Props[]).map((c) => c["key"])).toEqual(["label", "value"]);
  });
});
