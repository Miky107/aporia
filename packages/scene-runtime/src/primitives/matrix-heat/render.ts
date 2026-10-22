import type { Locale } from "../../i18n/locale.js";
import { formatNumber } from "../../format/number.js";
import { asString, RenderError, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { toneColor } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { gridSizeOf, latticeOf, type Lattice } from "./lattice.js";
import { shadeOf } from "./shade.js";
import { extentOf, matrixOf, type Extent, type Matrix } from "./values.js";

interface Scene {
  readonly lattice: Lattice;
  readonly extent: Extent;
  readonly tone: string;
  readonly locale: Locale;
}

/** One cell: its fill from the value, and the value as the tooltip. */
function cellNode(value: number, i: number, j: number, scene: Scene): VNode {
  const { cell, left, top } = scene.lattice;
  const fill = shadeOf(value, scene.extent, scene.tone);
  return h("g", { "data-cell": `${String(i)},${String(j)}` }, [
    h("title", {}, [formatNumber(value, scene.locale)]),
    h("rect", { x: left + j * cell, y: top + i * cell, width: cell, height: cell, fill }),
  ]);
}

/** O(cells) The shaded cells, after checking that the grid frame has the matrix's size. */
function cellsOf(matrix: Matrix, props: Props, ctx: RenderCtx): VNode[] {
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  const grid = gridSizeOf(props, ctx);
  if (grid.rows !== rows || grid.cols !== cols) {
    throw new RenderError(
      `matrix-heat is ${String(rows)} by ${String(cols)} but its grid is ${String(grid.rows)} by ${String(grid.cols)}`,
    );
  }
  const scene: Scene = {
    lattice: latticeOf(rows, cols, ctx.width, ctx.height),
    extent: extentOf(matrix),
    tone: toneColor(props["tone"], ["accent", "tension", "muted"], "accent"),
    locale: ctx.locale,
  };
  return matrix.flatMap((row, i) => row.map((value, j) => cellNode(value, i, j, scene)));
}

/** O(cells) Cells shaded by value over the grid frame named by `on`, which must have the matrix's size. `scale` is linear only. */
export function renderMatrixHeat(props: Props, ctx: RenderCtx): VNode[] {
  const id = asString(props["id"], "matrix-heat");
  const matrix = matrixOf(props);
  const cells = matrix.length === 0 ? [] : cellsOf(matrix, props, ctx);
  return [h("g", { "data-key": id, "data-primitive": "matrix-heat", "data-id": id }, cells)];
}
