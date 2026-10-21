import { formatNumber } from "../../format/number.js";
import type { Lang } from "../../i18n/lang.js";
import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { monoText, uiText } from "../shared/text.js";
import { color, GRID_LINE } from "../shared/tones.js";
import { columnsOf, rowsOf, type Column } from "./rows.js";

const PAD = 12;
const ROW = 22;
const HEADER = 30;

const cellText = (value: unknown, lang: Lang): string =>
  typeof value === "number" ? formatNumber(value, lang) : asString(value, "");

const headerCell = (column: Column, x: number): VNode =>
  uiText(
    { x, y: 20, "font-weight": 600 },
    column.unit === "" ? column.label : `${column.label} (${column.unit})`,
  );

function rowNodes(
  rows: readonly Props[],
  columns: readonly Column[],
  { colWidth, highlight, lang }: { colWidth: number; highlight: unknown; lang: Lang },
): VNode[] {
  return rows.flatMap((row, r) => {
    const y = HEADER + r * ROW;
    const marked = highlight === r || highlight === String(r);
    const band = marked
      ? [
          h("rect", {
            x: PAD / 2,
            y: y - 4,
            width: colWidth * columns.length + PAD,
            height: ROW,
            fill: color("accent"),
            "fill-opacity": 0.14,
          }),
        ]
      : [];
    const cells = columns.map((c, i) =>
      monoText(
        { x: PAD + i * colWidth, y: y + 12, fill: color("ink") },
        cellText(row[c.key], lang),
      ),
    );
    return [...band, ...cells];
  });
}

/** Header, rule and as many rows as fit the viewport (`data-rows-cut` counts those that did not); the table is its own frame. */
export function renderTable(props: Props, ctx: RenderCtx): VNode[] {
  const columns = columnsOf(props);
  const colWidth = (ctx.width - 2 * PAD) / Math.max(columns.length, 1);
  const fits = Math.max(Math.floor((ctx.height - HEADER - PAD) / ROW), 0);
  const all = rowsOf(props);
  const rows = all.slice(0, fits);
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
    lang: ctx.lang,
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
