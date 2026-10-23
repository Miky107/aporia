import { asBoolean, asString, RenderError, type Props } from "../../props/read.js";
import type { Box } from "../shared/boxes.js";
import { resolveValue } from "../shared/value.js";
import type { RenderCtx } from "../types.js";

const MAX_SIDE = 64;
export const PAD = 12;
/** Cells below this size would be too small to draw a line between; the grid is refused instead. */
const MIN_CELL = 2;
/** Room an axis title takes: one 12px line and its gap. */
export const TITLE = 18;
/** Room the index ticks take under the grid; on the left it grows with the widest index. */
export const TICK_H = 14;
const TICK_CHAR_W = 6.6;

export interface Lattice {
  readonly cell: number;
  readonly left: number;
  readonly top: number;
}

/** A grid as drawn: its size, its square cells, and whether row 0 sits at the bottom. */
export interface GridGeometry extends Lattice {
  readonly rows: number;
  readonly cols: number;
  readonly bottomUp: boolean;
  /** First index the ticks print (0 or 1). */
  readonly tickStart: number;
  readonly ticks: boolean;
  readonly xTitle: string;
  readonly yTitle: string;
}

/** O(1) A side of 1 to 64 cells: a number, or an expression over the params rounded to the nearest integer. */
export function sideOf(value: unknown, name: "rows" | "cols", ctx?: RenderCtx): number {
  const n = typeof value === "string" && ctx ? Math.round(resolveValue(value, ctx)) : value;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > MAX_SIDE) {
    throw new RenderError(`grid.${name} must be an integer from 1 to ${String(MAX_SIDE)}`);
  }
  return n;
}

/** O(1) Square cells as large as the canvas allows (less the padding), centred. */
export function latticeOf(rows: number, cols: number, width: number, height: number): Lattice {
  return latticeIn(rows, cols, { x: PAD, y: PAD, w: width - 2 * PAD, h: height - 2 * PAD });
}

/** O(1) Square cells as large as `room` allows, centred in it. */
function latticeIn(rows: number, cols: number, room: Box): Lattice {
  const cell = Math.min(room.w / cols, room.h / rows);
  if (!(cell >= MIN_CELL)) throw new RenderError("grid cells are too small for the canvas");
  return {
    cell,
    left: room.x + (room.w - cols * cell) / 2,
    top: room.y + (room.h - rows * cell) / 2,
  };
}

/** O(1) Width of the row indices on the left of the grid. */
export const rowIndexWidth = (rows: number, start: number): number =>
  String(rows - 1 + start).length * TICK_CHAR_W + 6;

/** O(1) The geometry of a grid primitive at this canvas: its sides (possibly from params), titles, ticks and origin. */
export function gridGeometry(props: Props, ctx: RenderCtx): GridGeometry {
  const rows = sideOf(props["rows"], "rows", ctx);
  const cols = sideOf(props["cols"], "cols", ctx);
  const ticks = asBoolean(props["ticks"], false);
  const tickStart = props["tickStart"] === 1 ? 1 : 0;
  const xTitle = asString(props["xTitle"], "");
  const yTitle = asString(props["yTitle"], "");
  const left = PAD + (yTitle === "" ? 0 : TITLE) + (ticks ? rowIndexWidth(rows, tickStart) : 0);
  const bottom = PAD + (xTitle === "" ? 0 : TITLE) + (ticks ? TICK_H : 0);
  const room = { x: left, y: PAD, w: ctx.width - left - PAD, h: ctx.height - PAD - bottom };
  const bottomUp = props["origin"] === "bottom";
  return { rows, cols, ...latticeIn(rows, cols, room), bottomUp, tickStart, ticks, xTitle, yTitle };
}

/** O(1) The box of cell (i, j): row i counted from the top, or from the bottom when the grid's origin is there. */
export function cellBoxOf(g: GridGeometry, i: number, j: number): Box {
  const row = g.bottomUp ? g.rows - 1 - i : i;
  return { x: g.left + j * g.cell, y: g.top + row * g.cell, w: g.cell, h: g.cell };
}

/** O(primitives) The geometry of the grid frame named `on`; undefined when no grid has that id. */
export function gridNamed(on: unknown, ctx: RenderCtx): GridGeometry | undefined {
  const grid = ctx.primitives.find((p) => p["id"] === on && p["type"] === "grid");
  return grid && gridGeometry(grid, ctx);
}
