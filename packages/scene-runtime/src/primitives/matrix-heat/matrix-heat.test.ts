import { describe, expect, it } from "vitest";
import { color } from "../shared/tones.js";
import type { Props } from "../../props/read.js";
import type { VNode } from "../../vdom/index.js";
import { grid } from "../grid/index.js";
import { contextFor, draw, outOfBounds } from "../text-structure.harness.js";
import { tableFallback } from "./degrade.js";
import { matrixHeat } from "./index.js";

const W = 240;
const H = 240;
const size = { width: W, height: H };
const board = { type: "grid", id: "g", rows: 2, cols: 3 };
const heat = {
  type: "matrix-heat",
  id: "m",
  on: "g",
  values: [
    [0, 5, 10],
    [2.5, 7.5, 10],
  ],
};
const scene: readonly Props[] = [board, heat];

const isNode = (child: VNode | string): child is VNode => typeof child !== "string";

/** The rect of one cell group. */
function rectOf(cell: VNode): VNode {
  const rect = cell.children.filter(isNode).find((c) => c.tag === "rect");
  if (rect === undefined) throw new Error("cell without a rect");
  return rect;
}

/** The cell groups of a drawing, keyed by "row,col". */
function cellsOf(nodes: readonly VNode[]): Map<string, VNode> {
  return new Map(
    nodes
      .flatMap((n) => n.children.filter(isNode))
      .map((cell) => [String(cell.attrs["data-cell"]), cell]),
  );
}

const fillOf = (cell: VNode | undefined): unknown =>
  cell === undefined ? undefined : rectOf(cell).attrs["fill"];
const boxOf = (cell: VNode): string =>
  ["x", "y", "width", "height"].map((name) => String(rectOf(cell).attrs[name])).join(",");

describe("matrix-heat: values and text", () => {
  it("matches the golden", async () => {
    await expect(draw(matrixHeat, scene, 1, size).svg).toMatchFileSnapshot(
      "__golden__/matrix-heat.svg",
    );
  });

  it("evaluates a cell written as an expression", () => {
    const expr = {
      ...heat,
      values: [
        ["2 * 5", 5, 10],
        ["0.5 * 5", "15 / 2", 20],
      ],
    };
    expect(matrixHeat.derive(expr, contextFor([board, expr], W, H))).toEqual({ min: 2.5, max: 20 });
  });

  it("derives the smallest and the largest value", () => {
    expect(matrixHeat.derive(heat, contextFor(scene, W, H))).toEqual({ min: 0, max: 10 });
  });

  it("derives the extent of negative and positive values", () => {
    const signed = { ...heat, values: [[-2, 3]] };
    expect(matrixHeat.derive(signed, contextFor([signed], W, H))).toEqual({ min: -2, max: 3 });
  });

  it("derives zero for an empty matrix", () => {
    const empty = { type: "matrix-heat", id: "e", on: "g", values: [] };
    expect(matrixHeat.derive(empty, contextFor([empty], W, H))).toEqual({ min: 0, max: 0 });
  });

  it("describes the size and the value range with the catalog template", () => {
    const ctx = contextFor(scene, W, H);
    expect(matrixHeat.describe(heat, matrixHeat.derive(heat, ctx), ctx)).toBe(
      "Matrix of 2 by 3, values from 0 to 10",
    );
  });
});

describe("matrix-heat: drawing", () => {
  it("lines its cells up with the outlines of the grid frame", () => {
    const ctx = contextFor(scene, W, H);
    const outlines = cellsOf(grid.render(board, ctx));
    const cells = cellsOf(matrixHeat.render(heat, ctx));
    expect([...cells].map(([key, cell]) => [key, boxOf(cell)])).toEqual(
      [...outlines].map(([key, cell]) => [key, boxOf(cell)]),
    );
  });

  it("shades the smallest value as the figure surface and the largest in the accent tone", () => {
    const cells = cellsOf(draw(matrixHeat, scene, 1, size).nodes);
    expect(fillOf(cells.get("0,0"))).toBe(
      `color-mix(in srgb, ${color("accent")} 0%, var(--scene-surface, #ffffff))`,
    );
    expect(fillOf(cells.get("0,2"))).toBe(
      `color-mix(in srgb, ${color("accent")} 100%, var(--scene-surface, #ffffff))`,
    );
  });

  it("takes the tone prop as the colour of the largest value", () => {
    const tense = { ...heat, tone: "tension" };
    const cells = cellsOf(matrixHeat.render(tense, contextFor([board, tense], W, H)));
    expect(fillOf(cells.get("0,2"))).toContain(`${color("tension")} 100%`);
  });
});

describe("matrix-heat: refusals", () => {
  it("throws when a value is neither a finite number nor an expression", () => {
    const bad = {
      ...heat,
      values: [
        [true, 1, 2],
        [0, 1, 2],
      ],
    };
    expect(() => draw(matrixHeat, [board, bad], 1, size)).toThrow(/finite number/);
  });

  it("throws on an expression naming an unresolved $param", () => {
    const bad = {
      ...heat,
      values: [
        ["$w", 1, 2],
        [0, 1, 2],
      ],
    };
    expect(() => draw(matrixHeat, [board, bad], 1, size)).toThrow();
  });

  it("throws when the rows differ in length", () => {
    const ragged = {
      ...heat,
      values: [
        [0, 1, 2],
        [3, 4],
      ],
    };
    expect(() => draw(matrixHeat, [board, ragged], 1, size)).toThrow(/same length/);
  });

  it("throws when the grid frame has another size", () => {
    const square = { ...board, rows: 3, cols: 3 };
    expect(() => draw(matrixHeat, [square, heat], 1, size)).toThrow(
      /is 2 by 3 but its grid is 3 by 3/,
    );
  });

  it("throws without a grid frame", () => {
    expect(() => draw(matrixHeat, [heat], 0, size)).toThrow(/needs a grid frame/);
  });

  it("refuses a matrix above 32 rows", () => {
    const tall = { ...heat, values: Array.from({ length: 33 }, () => [1]) };
    expect(() => draw(matrixHeat, [board, tall], 1, size)).toThrow(/at most 32 rows/);
  });
});

describe("matrix-heat: empty matrix, table and bounds", () => {
  it("draws no cells for an empty matrix", () => {
    const empty = { type: "matrix-heat", id: "e", on: "g", values: [] };
    expect(draw(matrixHeat, [empty], 0, size).nodes[0]?.children).toEqual([]);
  });

  it("degrades to a table with one row per matrix row", () => {
    const table = tableFallback(heat, contextFor(scene, W, H));
    expect(table["type"]).toBe("table");
    expect(table["rows"]).toEqual([
      { row: 1, c0: 0, c1: 5, c2: 10 },
      { row: 2, c0: 2.5, c1: 7.5, c2: 10 },
    ]);
    expect((table["columns"] as Props[]).map((c) => c["key"])).toEqual(["row", "c0", "c1", "c2"]);
  });

  it("keeps every cell inside the viewport", () => {
    const { nodes } = draw(matrixHeat, scene, 1, size);
    expect(nodes.flatMap((n) => outOfBounds(n, W, H))).toEqual([]);
  });
});
