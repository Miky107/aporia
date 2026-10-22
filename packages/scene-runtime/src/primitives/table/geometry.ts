import { asString, type Props } from "../../props/read.js";
import type { Box } from "../shared/boxes.js";
import { rightGutter } from "../callouts/items.js";
import type { RenderCtx } from "../types.js";
import { layoutTable, PAD, type TableLayout } from "./layout.js";

export { HEADER, PAD, ROW } from "./layout.js";

/** O(1) The band of the displayed row `r` (0-based, after sorting), across every column. */
export const rowBand = (layout: TableLayout, r: number, width: number): Box => ({
  x: PAD / 2,
  y: (layout.tops[r] ?? 0) - 4,
  w: width - PAD,
  h: layout.heights[r] ?? 0,
});

/** O(primitives x callouts) Width the table draws in: its region less the column kept for callouts at its rows. */
const tableWidth = (props: Props, ctx: Pick<RenderCtx, "primitives" | "width">): number =>
  ctx.width - rightGutter(asString(props["id"], ""), ctx);

/** O(primitives x callouts) The context a table paints with, narrowed by its callout column when it has one. */
export function tableCtx(props: Props, ctx: RenderCtx): RenderCtx {
  const width = tableWidth(props, ctx);
  return width === ctx.width ? ctx : { ...ctx, width };
}

/** O(rows * columns) The band of the row whose `_id` is `rowId`, for callouts; undefined when absent or cut. */
export function rowBoxOf(
  props: Props,
  rowId: string,
  ctx: Pick<RenderCtx, "primitives" | "width" | "height" | "locale">,
): Box | undefined {
  const width = tableWidth(props, ctx);
  const layout = layoutTable(props, { width, height: ctx.height, locale: ctx.locale });
  const r = layout.rows.findIndex((row) => asString(row["_id"], "") === rowId);
  return r < 0 ? undefined : rowBand(layout, r, width);
}
