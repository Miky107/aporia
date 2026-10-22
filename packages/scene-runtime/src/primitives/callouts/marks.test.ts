import { describe, expect, it } from "vitest";
import { renderScene } from "../../render.js";
import { displayProblems } from "../../scene/display.js";
import { sineSpec, withPrimitives } from "../../test-fixtures.js";
import { toSvgString } from "../../vdom/index.js";
import { gutterFor, type CalloutRef } from "./items.js";
import { axisMarkOf } from "./plot-anchor.js";

const SIZE = { width: 640, height: 400, params: { x0: 1 } };

/** The group of callout `n` of `notes`, as svg. */
const calloutOf = (svg: string, n: number): string =>
  new RegExp(`<g data-key="notes-callout-${String(n)}"[^]*?</g>`).exec(svg)?.[0] ?? "";

/** Where the leader of a callout ends; empty when it has none. */
function leaderEnd(group: string): number[] {
  const points = /<polyline points="([^"]+)"/.exec(group)?.[1]?.split(" ") ?? [];
  return points.length === 0 ? [] : (points.at(-1) ?? "").split(",").map(Number);
}

const svgOf = (...extra: Record<string, unknown>[]): string =>
  toSvgString(renderScene(withPrimitives(sineSpec(), ...extra), SIZE).tree);

describe("axis marks", () => {
  it("reads x= and y= marks and nothing else", () => {
    expect(axisMarkOf("x=2")).toEqual({ axis: "x", value: 2 });
    expect(axisMarkOf("y=-.5")).toEqual({ axis: "y", value: -0.5 });
    expect(axisMarkOf("z=1")).toBeUndefined();
    expect(axisMarkOf("x")).toBeUndefined();
  });
});

describe("callouts into a plot", () => {
  it("draws a leader to a mark on the x axis and one to a point", () => {
    const svg = svgOf(
      { type: "point", id: "p", at: { x: 1.57, y: 1 }, label: "P", on: "ax" },
      {
        type: "callouts",
        id: "notes",
        items: [
          { n: 1, target: "ax.x=3", label: "Half a turn" },
          { n: 2, target: "p", label: "The top" },
          { n: 3, target: "ax.x=99", label: "Off the axis" },
        ],
      },
    );
    const [mx, my] = leaderEnd(calloutOf(svg, 1));
    const [px, py] = leaderEnd(calloutOf(svg, 2));
    expect(my).toBeGreaterThan(py ?? Infinity);
    expect(mx).toBeGreaterThan(px ?? Infinity);
    expect(leaderEnd(calloutOf(svg, 3))).toEqual([]);
  });

  it("keeps long subs inside the figure", () => {
    const sub =
      "a long note that wraps across several lines of the column on the right of the plot";
    const spec = withPrimitives(sineSpec(), {
      type: "callouts",
      id: "notes",
      items: [1, 2, 3, 4].map((n) => ({
        n,
        target: `ax.x=${String(n)}`,
        label: `Mark ${String(n)}`,
        sub,
      })),
    });
    expect(displayProblems(spec, SIZE)).toEqual([]);
  });
});

describe("column width", () => {
  const item = (sub: string): CalloutRef => ({
    n: 1,
    target: "g",
    owner: "g",
    piece: "",
    label: "Label",
    sub,
    state: undefined,
    reveal: false,
  });

  it("takes a third of the width, and more only when the subs would be cut", () => {
    const long = "word ".repeat(30);
    expect(gutterFor([item(long)], 600)).toBeCloseTo(600 * 0.32);
    expect(gutterFor([item(long), item(long), item(long)], 600, 300)).toBeGreaterThan(600 * 0.32);
    expect(gutterFor([], 600)).toBe(0);
  });
});

describe("callouts into an assembly", () => {
  it("ends a leader on the piece it names", () => {
    const spec = {
      version: "2",
      model: { kind: "custom", domain: [0, 1], params: {}, checks: [] },
      primitives: [
        {
          type: "assembly",
          id: "a",
          pieces: [
            {
              id: "base",
              label: "Base",
              points: [
                [10, 10],
                [40, 10],
                [40, 40],
                [10, 40],
              ],
            },
            {
              id: "top",
              label: "Top",
              points: [
                [60, 60],
                [90, 60],
                [90, 90],
                [60, 90],
              ],
            },
          ],
        },
        {
          type: "callouts",
          id: "notes",
          items: [{ n: 1, target: "a.top", label: "The top piece" }],
        },
      ],
    };
    const result = renderScene(spec, { width: 640, height: 400 });
    expect(result.derived["notes"]).toEqual({ count: 1, placed: 1 });
    expect(leaderEnd(calloutOf(toSvgString(result.tree), 1))).toHaveLength(2);
  });
});
