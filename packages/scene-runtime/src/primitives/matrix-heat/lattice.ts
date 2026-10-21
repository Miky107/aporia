import { requireNumber, RenderError, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";

/** Padding around the lattice; the same as the grid frame's, so the cells land on its outlines. */
const PAD = 12;
/** Cells below this size cannot be drawn; the grid frame refuses them too. */
const MIN_CELL = 2;

export interface Lattice {
  readonly cell: number;
  readonly left: number;
  readonly top: number;
}

/** O(1) Square cells of a rows x cols lattice, as large as the canvas allows and centred. Mirrors `latticeOf` in ../grid/render.ts. */
export function latticeOf(rows: number, cols: number, width: number, height: number): Lattice {
  const cell = Math.min((width - 2 * PAD) / cols, (height - 2 * PAD) / rows);
  if (cell < MIN_CELL) throw new RenderError("matrix-heat cells are too small for the canvas");
  return { cell, left: (width - cols * cell) / 2, top: (height - rows * cell) / 2 };
}

/** O(primitives) Size of the grid frame that `props.on` names. Throws unless `on` names a grid. */
export function gridSizeOf(props: Props, ctx: RenderCtx): { rows: number; cols: number } {
  const on = props["on"];
  const grid = ctx.primitives.find((p) => p["id"] === on && p["type"] === "grid");
  if (grid === undefined)
    throw new RenderError("matrix-heat needs a grid frame: on must name a grid");
  return {
    rows: requireNumber(grid["rows"], "grid.rows"),
    cols: requireNumber(grid["cols"], "grid.cols"),
  };
}
