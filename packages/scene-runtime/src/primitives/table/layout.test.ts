import { describe, expect, it } from "vitest";
import { createLocale } from "../../i18n/locale.js";
import type { Props } from "../../props/read.js";
import type { VNode } from "../../vdom/index.js";
import { draw } from "../text-structure.harness.js";
import { table } from "./index.js";
import { layoutTable, ROW, shareWidths } from "./layout.js";

const en = createLocale("en");
const PROSE =
  "the export keeps running on the worker after the person cancels it, and nobody is told";

const cases: Props = {
  type: "table",
  id: "t",
  columns: [
    { key: "id", label: "Case" },
    { key: "what", label: "What happens" },
  ],
  rows: [
    { _id: "small", id: "1k", what: "query: 0.6 s" },
    { _id: "cancel", id: "cancel", what: PROSE },
    { _id: "mail", id: "mail", what: "the file is lost" },
  ],
};

const find = (node: VNode, test: (n: VNode) => boolean): VNode[] => [
  ...(test(node) ? [node] : []),
  ...node.children.flatMap((c) => (typeof c === "string" ? [] : find(c, test))),
];

/** Rightmost character a monospace text may reach, at the cell's average advance. */
const rightEdge = (n: VNode): number =>
  Number(n.attrs["x"]) +
  n.children.filter((c) => typeof c === "string").join("").length * 10.5 * 0.6;

describe("table layout", () => {
  it("gives the prose column the room and wraps its long cell, growing only that row", () => {
    const layout = layoutTable(cases, { width: 480, height: 300, locale: en });
    expect(layout.widths[1]).toBeGreaterThan(2 * (layout.widths[0] ?? 0));
    expect(layout.lines[1]?.[1]?.length).toBeGreaterThan(1);
    expect(layout.heights[0]).toBe(ROW);
    expect(layout.heights[1]).toBeGreaterThan(ROW);
    expect(layout.tops[2]).toBe((layout.tops[1] ?? 0) + (layout.heights[1] ?? 0));
  });

  it("never lets a cell run past the table, even at phone width", () => {
    const root = draw(table, [cases], 0, { width: 300, height: 300 }).nodes[0] as VNode;
    const cells = find(root, (n) => n.tag === "text" && n.attrs["font-family"] !== undefined);
    expect(cells.length).toBeGreaterThan(6);
    expect(Math.max(...cells.map(rightEdge))).toBeLessThanOrEqual(300 - 12 + 1);
  });

  it("follows the author's width weights over the content", () => {
    const columns = [
      { key: "id", label: "Case", width: 3 },
      { key: "what", label: "What happens" },
    ];
    const layout = layoutTable({ ...cases, columns }, { width: 480, height: 300, locale: en });
    expect(layout.widths[0]).toBeCloseTo(3 * (layout.widths[1] ?? 0));
  });

  it("wraps less before it cuts a row, and cuts only what one line per row cannot hold", () => {
    const tight = layoutTable(cases, { width: 300, height: 30 + 12 + 3 * ROW, locale: en });
    expect(tight.cut).toBe(0);
    expect(tight.heights).toEqual([ROW, ROW, ROW]);
    expect(layoutTable(cases, { width: 300, height: 30 + 12 + 2 * ROW, locale: en }).cut).toBe(1);
  });

  it("parts the rows with hairlines and lights a row named by its _id", () => {
    const root = draw(table, [{ ...cases, highlightRow: "cancel" }], 0).nodes[0] as VNode;
    const rows = find(root, (n) => String(n.attrs["data-key"]).startsWith("row:"));
    const lines = rows.map(
      (g) => g.children.filter((c) => typeof c !== "string" && c.tag === "line").length,
    );
    expect(lines).toEqual([1, 1, 0]);
    const lit = rows.map((g) => find(g, (n) => n.attrs["fill-opacity"] === 0.14).length);
    expect(lit).toEqual([0, 1, 0]);
  });

  it("holds a column at its longest word and lets the others share the rest", () => {
    expect(shareWidths([1, 1, 2], [10, 80, 10], 200)).toEqual([40, 80, 80]);
    expect(shareWidths([1, 1], [150, 150], 200)).toEqual([100, 100]);
  });
});
