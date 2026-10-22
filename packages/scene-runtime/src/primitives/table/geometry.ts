import { asString, type Props } from "../../props/read.js";
import type { Box } from "../shared/boxes.js";
import { rightGutter } from "../callouts/items.js";
import type { RenderCtx } from "../types.js";
import { rowsOf } from "./rows.js";

export const PAD = 12;
export const ROW = 22;
export const HEADER = 30;

/** O(1) Rows the viewport holds below the header. */
export const rowsFitting = (height: number): number =>
  Math.max(Math.floor((height - HEADER - PAD) / ROW), 0);

/** O(1) The band of the displayed row `r` (0-based, after sorting), across every column. */
export const rowBand = (r: number, width: number): Box => ({
  x: PAD / 2,
  y: HEADER + r * ROW - 4,
  w: width - PAD,
  h: ROW,
});

/** O(primitives x callouts) Width the table draws in: its region less the column kept for callouts at its rows. */
const tableWidth = (props: Props, ctx: Pick<RenderCtx, "primitives" | "width">): number =>
  ctx.width - rightGutter(asString(props["id"], ""), ctx);

/** O(primitives x callouts) The context a table paints with, narrowed by its callout column when it has one. */
export function tableCtx(props: Props, ctx: RenderCtx): RenderCtx {
  const width = tableWidth(props, ctx);
  return width === ctx.width ? ctx : { ...ctx, width };
}

/** O(rows log rows) The band of the row whose `_id` is `rowId`, for callouts; undefined when absent or cut. */
export function rowBoxOf(
  props: Props,
  rowId: string,
  ctx: Pick<RenderCtx, "primitives" | "width" | "height">,
): Box | undefined {
  const r = rowsOf(props)
    .slice(0, rowsFitting(ctx.height))
    .findIndex((row) => asString(row["_id"], "") === rowId);
  return r < 0 ? undefined : rowBand(r, tableWidth(props, ctx));
}
