import { formatNumber } from "../../format/number.js";
import { asString, RenderError, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { monoText } from "../shared/text.js";
import { GRID_LINE, TEXT_INK } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";

const MAX_SIDE = 64;
const PAD = 12;
/** Cells below this size would be too small to draw a line between; the grid is refused instead. */
const MIN_CELL = 2;
/** Cells below this size carry no label (the text would not fit). */
const LABEL_MIN = 16;

interface Lattice {
  readonly cell: number;
  readonly left: number;
  readonly top: number;
}

function sideOf(value: unknown, name: "rows" | "cols"): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > MAX_SIDE) {
    throw new RenderError(`grid.${name} must be an integer from 1 to ${String(MAX_SIDE)}`);
  }
  return value;
}

/** O(1) Square cells as large as the canvas allows (less the padding), centred. */
function latticeOf(rows: number, cols: number, width: number, height: number): Lattice {
  const cell = Math.min((width - 2 * PAD) / cols, (height - 2 * PAD) / rows);
  if (cell < MIN_CELL) throw new RenderError("grid cells are too small for the canvas");
  return { cell, left: (width - cols * cell) / 2, top: (height - rows * cell) / 2 };
}

interface Scene {
  readonly lattice: Lattice;
  readonly expr: string;
  readonly ctx: RenderCtx;
}

/** One cell: its outline and, when it is large enough and the expression is set, its value at (i, j). */
function cellNode(i: number, j: number, scene: Scene): VNode {
  const { lattice, expr, ctx } = scene;
  const { cell, left, top } = lattice;
  const x = left + j * cell;
  const y = top + i * cell;
  const outline = h("rect", { x, y, width: cell, height: cell, fill: "none", stroke: GRID_LINE });
  const label =
    expr === "" || cell < LABEL_MIN
      ? []
      : [
          monoText(
            { x: x + cell / 2, y: y + cell / 2 + 4, "text-anchor": "middle", fill: TEXT_INK },
            formatNumber(ctx.evalExpr(expr, { i, j }), ctx.locale),
          ),
        ];
  return h("g", { "data-cell": `${String(i)},${String(j)}` }, [outline, ...label]);
}

/** O(rows * cols) A discrete lattice of square cells; `cellLabel` is evaluated at each cell with 0-based `i` (row) and `j` (column). */
export function renderGrid(props: Props, ctx: RenderCtx): VNode[] {
  const rows = sideOf(props["rows"], "rows");
  const cols = sideOf(props["cols"], "cols");
  const scene: Scene = {
    lattice: latticeOf(rows, cols, ctx.width, ctx.height),
    expr: asString(props["cellLabel"], ""),
    ctx,
  };
  const cells = Array.from({ length: rows * cols }, (_, k) =>
    cellNode(Math.floor(k / cols), k % cols, scene),
  );
  const id = asString(props["id"], "grid");
  return [h("g", { "data-key": id, "data-primitive": "grid", "data-id": id }, cells)];
}
