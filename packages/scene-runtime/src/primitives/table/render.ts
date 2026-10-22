import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { monoText, uiText } from "../shared/text.js";
import { color, GRID_LINE } from "../shared/tones.js";
import { rowBand } from "./geometry.js";
import { charsFitting, ellipsize } from "../shared/ellipsis.js";
import { HEADER, headerText, layoutTable, LINE, PAD, type TableLayout } from "./layout.js";
import { newMark, newRows, rowTone } from "./marks.js";

interface RowsInput {
  readonly layout: TableLayout;
  readonly highlight: unknown;
  readonly fresh: ReadonlySet<number>;
  readonly ctx: RenderCtx;
}

/** O(1) Whether `highlightRow` names this row, by its index or by its `_id`. */
const highlighted = (row: Props, r: number, highlight: unknown): boolean =>
  highlight === r ||
  highlight === String(r) ||
  (typeof highlight === "string" && highlight !== "" && highlight === asString(row["_id"], ""));

/** O(1) The marks under a row: the highlight wash, or the new-row wash and its `+`. */
function rowMarks(row: Props, r: number, { layout, highlight, fresh, ctx }: RowsInput): VNode[] {
  const band = rowBand(layout, r, ctx.width);
  if (fresh.has(r)) return newMark(asString(row["_id"], ""), band, ctx.reducedMotion);
  if (!highlighted(row, r, highlight)) return [];
  const wash = { x: band.x, y: band.y, width: band.w, height: band.h };
  return [h("rect", { ...wash, fill: color("accent"), "fill-opacity": 0.14 })];
}

/** O(1) An invisible band over a whole row, so a host can light the row the pointer or the keyboard is on. */
function rowHit(layout: TableLayout, r: number, width: number): VNode {
  const band = rowBand(layout, r, width);
  const hit = { x: band.x, y: band.y, width: band.w, height: band.h };
  return h("rect", { ...hit, fill: color("accent"), "fill-opacity": 0, "data-hit": "row" });
}

/** O(1) The hairline under a row, but the last: rows read apart even when their cells wrap. */
function separator(layout: TableLayout, r: number, width: number): VNode[] {
  if (r === layout.rows.length - 1) return [];
  const band = rowBand(layout, r, width);
  const y = band.y + band.h;
  return [
    h("line", { x1: PAD, y1: y, x2: width - PAD, y2: y, stroke: GRID_LINE, "stroke-opacity": 0.6 }),
  ];
}

/** O(lines) A cell, one text per wrapped line. */
const cellNodes = (lines: readonly string[], x: number, top: number, fill: string): VNode[] =>
  lines.map((line, k) => monoText({ x, y: top + 12 + k * LINE, fill }, line));

/** O(rows * columns) One keyed group per displayed row (`row:<index>`): its hit band, marks, cells and rule. */
function rowNodes(input: RowsInput): VNode[] {
  const { layout, ctx } = input;
  return layout.rows.map((row, r) => {
    const top = layout.tops[r] ?? 0;
    const fill = color(rowTone(row, ctx.evalExpr));
    const cells = layout.columns.flatMap((_, i) =>
      cellNodes(layout.lines[r]?.[i] ?? [], layout.xs[i] ?? PAD, top, fill),
    );
    return h("g", { "data-key": `row:${String(r)}` }, [
      rowHit(layout, r, ctx.width),
      ...rowMarks(row, r, input),
      ...cells,
      ...separator(layout, r, ctx.width),
    ]);
  });
}

/** O(columns) The header, each label cut to its column. */
const headerNodes = (layout: TableLayout): VNode[] =>
  layout.columns.map((c, i) =>
    uiText(
      { x: layout.xs[i] ?? PAD, y: 20, "font-weight": 600 },
      ellipsize(headerText(c), charsFitting((layout.widths[i] ?? 0) - 8, 12 * 0.55)),
    ),
  );

/**
 * O(rows * columns) Header, rule and as many rows as fit the viewport (`data-rows-cut` counts those that did not); the
 * table is its own frame. Columns share the width by content (or the author's `width`), long cells wrap and grow their
 * row, and hairlines part the rows. Rows new against `diffFrom` carry `data-new` and a `+`; sealed rows add an origin column.
 */
export function renderTable(props: Props, ctx: RenderCtx): VNode[] {
  const layout = layoutTable(props, ctx);
  const rule = h("line", {
    x1: PAD,
    y1: HEADER - 5,
    x2: ctx.width - PAD,
    y2: HEADER - 5,
    stroke: GRID_LINE,
  });
  const body = rowNodes({
    layout,
    highlight: props["highlightRow"],
    fresh: newRows(props, layout.rows),
    ctx,
  });
  const cut = layout.cut > 0 ? { "data-rows-cut": layout.cut } : {};
  return [
    h("g", { "data-primitive": "table", "data-id": String(props["id"]), ...cut }, [
      ...headerNodes(layout),
      rule,
      ...body,
    ]),
  ];
}
