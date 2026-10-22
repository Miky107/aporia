import { formatNumber } from "../../format/number.js";
import { templateOf, type Locale } from "../../i18n/locale.js";
import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { charsFitting, ellipsize } from "../shared/ellipsis.js";
import { monoText, uiText } from "../shared/text.js";
import { color, GRID_LINE } from "../shared/tones.js";
import { HEADER, PAD, ROW, rowBand, rowsFitting } from "./geometry.js";
import { hasProvenance, newMark, newRows, provenanceOf, PROV_KEY, sealText } from "./marks.js";
import { columnsOf, rowsOf, type Column } from "./rows.js";

interface RowsInput {
  readonly colWidth: number;
  readonly highlight: unknown;
  readonly fresh: ReadonlySet<number>;
  readonly ctx: RenderCtx;
}

/** O(1) A cell's text; the seal column shows glyph and word, cut to its column. */
function cellText(row: Props, key: string, colWidth: number, locale: Locale): string {
  if (key === PROV_KEY) {
    const prov = provenanceOf(row);
    return prov === undefined
      ? ""
      : ellipsize(sealText(prov, locale), charsFitting(colWidth - 4, 10.5 * 0.6));
  }
  const value = row[key];
  return typeof value === "number" ? formatNumber(value, locale) : asString(value, "");
}

const headerCell = (column: Column, x: number): VNode =>
  uiText(
    { x, y: 20, "font-weight": 600 },
    column.unit === "" ? column.label : `${column.label} (${column.unit})`,
  );

/** O(1) The marks under a row: the highlight wash, or the new-row wash and its `+`. */
function rowMarks(row: Props, r: number, { highlight, fresh, ctx }: RowsInput): VNode[] {
  const band = rowBand(r, ctx.width);
  if (fresh.has(r)) return newMark(asString(row["_id"], ""), band, ctx.reducedMotion);
  if (highlight !== r && highlight !== String(r)) return [];
  return [
    h("rect", {
      x: band.x,
      y: band.y,
      width: band.w,
      height: band.h,
      fill: color("accent"),
      "fill-opacity": 0.14,
    }),
  ];
}

/** O(1) An invisible band over a whole row, so a host can light the row the pointer or the keyboard is on. */
function rowHit(r: number, width: number): VNode {
  const band = rowBand(r, width);
  return h("rect", {
    x: band.x,
    y: band.y,
    width: band.w,
    height: band.h,
    fill: color("accent"),
    "fill-opacity": 0,
    "data-hit": "row",
  });
}

/** O(rows * columns) One keyed group per displayed row (`row:<index>`): its hit band, marks and cells, in paint order. */
function rowNodes(rows: readonly Props[], columns: readonly Column[], input: RowsInput): VNode[] {
  return rows.map((row, r) => {
    const y = HEADER + r * ROW;
    const cells = columns.map((c, i) =>
      monoText(
        { x: PAD + i * input.colWidth, y: y + 12, fill: color("ink") },
        cellText(row, c.key, input.colWidth, input.ctx.locale),
      ),
    );
    return h("g", { "data-key": `row:${String(r)}` }, [
      rowHit(r, input.ctx.width),
      ...rowMarks(row, r, input),
      ...cells,
    ]);
  });
}

/** O(rows) The declared columns, plus the seal column when any row carries a provenance. */
function columnsShown(props: Props, rows: readonly Props[], locale: Locale): Column[] {
  const declared = columnsOf(props);
  if (!hasProvenance(rows)) return declared;
  return [...declared, { key: PROV_KEY, label: templateOf(locale, "column.provenance"), unit: "" }];
}

/**
 * O(rows * columns) Header, rule and as many rows as fit the viewport (`data-rows-cut` counts those that did not); the
 * table is its own frame. Rows new against `diffFrom` carry `data-new` and a `+`; sealed rows add an origin column.
 */
export function renderTable(props: Props, ctx: RenderCtx): VNode[] {
  const all = rowsOf(props);
  const columns = columnsShown(props, all, ctx.locale);
  const colWidth = (ctx.width - 2 * PAD) / Math.max(columns.length, 1);
  const rows = all.slice(0, rowsFitting(ctx.height));
  const header = columns.map((c, i) => headerCell(c, PAD + i * colWidth));
  const rule = h("line", {
    x1: PAD,
    y1: HEADER - 8,
    x2: ctx.width - PAD,
    y2: HEADER - 8,
    stroke: GRID_LINE,
  });
  const body = rowNodes(rows, columns, {
    colWidth,
    highlight: props["highlightRow"],
    fresh: newRows(props, rows),
    ctx,
  });
  const cut = all.length - rows.length > 0 ? { "data-rows-cut": all.length - rows.length } : {};
  return [
    h("g", { "data-primitive": "table", "data-id": String(props["id"]), ...cut }, [
      ...header,
      rule,
      ...body,
    ]),
  ];
}
