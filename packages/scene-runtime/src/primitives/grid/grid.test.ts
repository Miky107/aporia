import { describe, expect, it } from "vitest";
import { draw, outOfBounds } from "../text-structure.harness.js";
import { grid } from "./index.js";

const board = { type: "grid", id: "g", rows: 3, cols: 4, cellLabel: "i * 4 + j" };
const SIZE = { width: 480, height: 220 };

describe("grid", () => {
  it("matches the golden", async () => {
    await expect(draw(grid, [board], 0, SIZE).svg).toMatchFileSnapshot("__golden__/grid.svg");
  });

  it("draws one cell per lattice position, labelled by the expression over (i, j)", () => {
    const { svg } = draw(grid, [board], 0, SIZE);
    expect(svg.match(/data-cell=/g)).toHaveLength(12);
    expect(svg).toContain(">6</text>");
    expect(svg).toContain(">11</text>");
  });

  it("keeps every cell on the canvas", () => {
    const { nodes } = draw(grid, [board], 0, SIZE);
    expect(nodes.flatMap((n) => outOfBounds(n, SIZE.width, SIZE.height))).toEqual([]);
  });

  it("leaves cells unlabelled when they are too small to read", () => {
    const dense = { ...board, rows: 64, cols: 64, cellLabel: "i" };
    const { svg } = draw(grid, [dense], 0, SIZE);
    expect(svg.match(/data-cell=/g)).toHaveLength(64 * 64);
    expect(svg).not.toContain("<text");
  });

  it("derives nothing and describes the size with the catalog template", () => {
    const { ctx } = draw(grid, [board], 0, SIZE);
    expect(grid.derive(board, ctx)).toEqual({});
    expect(grid.describe(board, grid.derive(board, ctx), ctx)).toBe("Grid of 3 by 4");
  });

  it("rejects a side outside 1 to 64", () => {
    expect(() => draw(grid, [{ ...board, rows: 0 }], 0, SIZE)).toThrow(/integer from 1 to 64/);
    expect(() => draw(grid, [{ ...board, cols: 65 }], 0, SIZE)).toThrow(/integer from 1 to 64/);
  });

  it("refuses a canvas too short for the cells", () => {
    const huge = { ...board, rows: 64, cols: 64 };
    expect(() => draw(grid, [huge], 0, { width: 480, height: 60 })).toThrow(/too small/);
  });
});
