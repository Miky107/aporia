import { describe, expect, it } from "vitest";
import { substituteParams } from "../../bindings/substitute.js";
import { color } from "../shared/tones.js";
import { fallbackFor } from "../../degrade/fallback.js";
import { requireFrame } from "../../frame/index.js";
import type { Props } from "../../props/read.js";
import { h, toSvgString, type VNode } from "../../vdom/index.js";
import { contextFor } from "../text-structure.harness.js";
import type { PrimitiveDef } from "../types.js";
import { tableFallback } from "./degrade.js";
import { scatter } from "./index.js";

const W = 480;
const H = 220;
const axes = { type: "axes", id: "ax", x: { range: [0, 4] }, y: { range: [0, 6] } };
const cloud = {
  type: "scatter",
  id: "sc",
  on: "ax",
  points: [
    [1, 2],
    [2, 3.5],
    [3, 3.9],
  ],
};
const scene: readonly Props[] = [axes, cloud];
const ctx = contextFor(scene, W, H);

/** Renders `target` against `props`, returning the nodes and an SVG string of them. */
function paint(props: readonly Props[], target: Props): { nodes: VNode[]; svg: string } {
  const nodes = scatter.render(target, contextFor(props, W, H));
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

/** The point circles of the primitive, in drawing order. */
function circles(nodes: readonly VNode[]): VNode[] {
  return nodes
    .flatMap((n) => n.children.filter((c): c is VNode => typeof c !== "string"))
    .flatMap((g) => g.children.filter((c): c is VNode => typeof c !== "string"))
    .filter((c) => c.tag === "circle");
}

describe("scatter derive", () => {
  it("derives a zero count and no slope when there are no points", () => {
    expect(scatter.derive({ ...cloud, points: [] }, ctx)).toEqual({ count: 0, total: 0 });
    expect(scatter.derive({ type: "scatter", id: "sc", on: "ax" }, ctx)).toEqual({
      count: 0,
      total: 0,
    });
  });

  it("derives a count of one and no slope for a single point", () => {
    const derived = scatter.derive({ ...cloud, points: [[1, 2]] }, ctx);
    expect(derived).toEqual({ count: 1, total: 1 });
    expect(derived).not.toHaveProperty("slope");
  });

  it("counts a point outside the axes range and fits it with the others", () => {
    const derived = scatter.derive(
      {
        ...cloud,
        points: [
          [1, 1],
          [5, 2],
          [2, 3],
        ],
      },
      ctx,
    );
    expect(derived["count"]).toBe(3);
    expect(derived["slope"]).toBeCloseTo(3 / 26, 10);
  });

  it("skips malformed pairs, which neither count nor draw", () => {
    const messy = { ...cloud, points: [[1, 1], [2], ["a", 3], [3, 4], [4, "5"], [1, 2, 3]] };
    expect(scatter.derive(messy, ctx)["count"]).toBe(2);
    expect(circles(paint(scene, messy).nodes)).toHaveLength(2);
  });

  it("omits the slope when every x is the same", () => {
    const derived = scatter.derive(
      {
        ...cloud,
        points: [
          [1, 2],
          [1, 3],
        ],
      },
      ctx,
    );
    expect(derived).toEqual({ count: 2, total: 2 });
    expect(derived).not.toHaveProperty("slope");
  });

  it("describes the count with the catalog template", () => {
    expect(scatter.describe(cloud, scatter.derive(cloud, ctx), ctx)).toBe("3 points");
  });
});

describe("scatter render", () => {
  it("matches the golden", async () => {
    const withFar = {
      ...cloud,
      points: [
        [1, 2],
        [2, 3.5],
        [3, 3.9],
        [9, 1],
      ],
    };
    await expect(paint([axes, withFar], withFar).svg).toMatchFileSnapshot("__golden__/scatter.svg");
  });

  it("draws one circle per point at its pixel position", () => {
    const frame = requireFrame(ctx.frame, "test");
    const dots = circles(paint(scene, cloud).nodes);
    expect(dots).toHaveLength(3);
    // Attributes are serialised to two decimals, so compare within 0.05 px.
    expect(Number(dots[0]?.attrs["cx"])).toBeCloseTo(frame.px(1), 1);
    expect(Number(dots[0]?.attrs["cy"])).toBeCloseTo(frame.py(2), 1);
  });

  it("draws points outside the plot without throwing", () => {
    const far = {
      ...cloud,
      points: [
        [100, -50],
        [1, 1],
      ],
    };
    expect(circles(paint([axes, far], far).nodes)).toHaveLength(2);
  });

  it("needs an axes frame", () => {
    expect(() => paint([cloud], cloud)).toThrow(/needs an axes frame/);
  });
});

describe("scatter radius and tone", () => {
  it("takes a bound $param as the radius", () => {
    const bound = substituteParams({ ...cloud, radius: "$r" }, { r: 5 }) as Props;
    expect(circles(paint(scene, bound).nodes).map((c) => c.attrs["r"])).toEqual([5, 5, 5]);
  });

  it("uses the default radius when the $param is unresolved", () => {
    expect(
      circles(paint(scene, { ...cloud, radius: "$r" }).nodes).map((c) => c.attrs["r"]),
    ).toEqual([3, 3, 3]);
  });

  it("clamps a numeric radius to the range one to twelve", () => {
    expect(circles(paint(scene, { ...cloud, radius: 99 }).nodes).map((c) => c.attrs["r"])).toEqual([
      12, 12, 12,
    ]);
    expect(circles(paint(scene, { ...cloud, radius: 0 }).nodes).map((c) => c.attrs["r"])).toEqual([
      1, 1, 1,
    ]);
  });

  it("fills with the tone, accent by default and for a tone outside the allowed set", () => {
    const fills = (target: Props): unknown[] =>
      circles(paint(scene, target).nodes).map((c) => c.attrs["fill"]);
    expect(fills(cloud)).toEqual([color("accent"), color("accent"), color("accent")]);
    expect(fills({ ...cloud, tone: "tension" })).toEqual([
      color("tension"),
      color("tension"),
      color("tension"),
    ]);
    expect(fills({ ...cloud, tone: "ink" })).toEqual([color("ink"), color("ink"), color("ink")]);
    expect(fills({ ...cloud, tone: "gold" })).toEqual([
      color("accent"),
      color("accent"),
      color("accent"),
    ]);
  });
});

describe("scatter degradation", () => {
  it("degrades to a table with one row per well-formed point", () => {
    const table = tableFallback({
      ...cloud,
      points: [
        [1, 2],
        ["x", 9],
        [3, 3.9],
      ],
    });
    expect(table["type"]).toBe("table");
    expect(table["rows"]).toEqual([
      { x: 1, y: 2 },
      { x: 3, y: 3.9 },
    ]);
    expect((table["columns"] as Props[]).map((c) => c["key"])).toEqual(["x", "y"]);
  });

  it("reaches the table through the fallback ladder", () => {
    const tableDef: PrimitiveDef = {
      phase: 1,
      render: () => [],
      derive: () => ({}),
      describe: () => "table",
    };
    const fallback = fallbackFor(cloud, ctx, { table: tableDef });
    expect(fallback?.to).toBe("table");
    expect(fallback?.props["rows"]).toEqual([
      { x: 1, y: 2 },
      { x: 2, y: 3.5 },
      { x: 3, y: 3.9 },
    ]);
  });
});
