import { describe, expect, it } from "vitest";
import { createContext } from "../../context.js";
import { h, toSvgString } from "../../vdom/index.js";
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

describe("grid params, fills and titles", () => {
  it.each([false, true])("keeps the row title attached as the grid centers, ticks=%s", (ticks) => {
    const framed = { ...board, rows: 4, cols: 4, ticks, yTitle: "row" };
    const gaps = [320, 800].map((width) => {
      const size = { width, height: 300 };
      const { svg, nodes } = draw(grid, [framed], 0, size);
      const left = Number(/data-cell="0,0"><rect x="([-\d.]+)"/.exec(svg)?.[1]);
      const titleX = Number(/rotate\(-90 ([-\d.]+) /.exec(svg)?.[1]);
      expect(titleX).toBeGreaterThan(0);
      expect(titleX).toBeLessThan(left);
      expect(nodes.flatMap((node) => outOfBounds(node, width, size.height))).toEqual([]);
      return left - titleX;
    });
    expect(gaps[0]).toBeCloseTo(gaps[1] ?? 0);
  });

  it("reads its sides from params", () => {
    const props = { ...board, rows: "$n", cols: "$n + 1" };
    const ctx = createContext({
      model: { kind: "custom", params: { n: { init: 2, range: [1, 8], step: 1 } }, checks: [] },
      props: [props],
      params: { n: 2 },
      ...SIZE,
      reducedMotion: false,
    });
    const svg = toSvgString(h("g", {}, grid.render(props, ctx)));
    expect(svg.match(/data-cell=/g)).toHaveLength(6);
  });

  it("lights the cells where cellFill is nonzero, with its label in the surface colour", () => {
    const lit = { ...board, cellFill: "i == 1 && j == 2", tone: "tension" };
    const { svg } = draw(grid, [lit], 0, SIZE);
    expect(svg.match(/data-state="lit"/g)).toHaveLength(1);
    const cell = svg.slice(svg.indexOf('data-cell="1,2"'));
    expect(cell.slice(0, cell.indexOf("</g>"))).toContain("--scene-tension");
    expect(cell.slice(0, cell.indexOf("</g>"))).toContain("--scene-surface");
  });

  it("prints titles and indices, and counts rows from the bottom with origin bottom", () => {
    const framed = {
      ...board,
      xTitle: "column",
      yTitle: "row",
      ticks: true,
      tickStart: 1,
      origin: "bottom",
    };
    const { svg, nodes } = draw(grid, [framed], 0, SIZE);
    expect(svg).toContain(">column</text>");
    expect(svg).toContain("rotate(-90");
    expect(svg).toContain(">4</text>");
    const y = (key: string): number =>
      Number(new RegExp(`data-cell="${key}"><rect x="[-\\d.]+" y="([-\\d.]+)"`).exec(svg)?.[1]);
    expect(y("0,0")).toBeGreaterThan(y("2,0"));
    expect(nodes.flatMap((n) => outOfBounds(n, SIZE.width, SIZE.height))).toEqual([]);
  });
});
