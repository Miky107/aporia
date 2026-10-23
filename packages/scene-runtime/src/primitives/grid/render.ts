import { formatNumber } from "../../format/number.js";
import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import { monoText, uiText } from "../shared/text.js";
import { GRID_LINE, SURFACE, TEXT_INK, TEXT_MUTED, toneColor } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import {
  cellBoxOf,
  gridGeometry,
  rowIndexWidth,
  TICK_H,
  TITLE,
  type GridGeometry,
} from "./geometry.js";

export { latticeOf, sideOf, type Lattice } from "./geometry.js";

/** Cells below this size carry no label (the text would not fit). */
const LABEL_MIN = 16;
/** Least room between two printed indices along an axis. */
const TICK_ROOM = 16;

interface Scene {
  readonly g: GridGeometry;
  readonly label: string;
  readonly fill: string;
  readonly tone: string;
  readonly ctx: RenderCtx;
}

/** O(1) Whether `cellFill` lights cell (i, j): any nonzero value. */
const litAt = (scene: Scene, i: number, j: number): boolean =>
  scene.fill !== "" && scene.ctx.evalExpr(scene.fill, { i, j }) !== 0;

/** One cell: its outline, filled in tone when `cellFill` lights it, and its value at (i, j) when large enough to read. */
function cellNode(i: number, j: number, scene: Scene): VNode {
  const { g, label, ctx } = scene;
  const box = cellBoxOf(g, i, j);
  const lit = litAt(scene, i, j);
  const outline = h("rect", {
    x: box.x,
    y: box.y,
    width: box.w,
    height: box.h,
    fill: lit ? scene.tone : "none",
    stroke: GRID_LINE,
  });
  const text =
    label === "" || g.cell < LABEL_MIN
      ? []
      : [
          monoText(
            {
              x: box.x + box.w / 2,
              y: box.y + box.h / 2 + 4,
              "text-anchor": "middle",
              fill: lit ? SURFACE : TEXT_INK,
            },
            formatNumber(ctx.evalExpr(label, { i, j }), ctx.locale),
          ),
        ];
  return h(
    "g",
    { "data-cell": `${String(i)},${String(j)}`, ...(lit ? { "data-state": "lit" } : {}) },
    [outline, ...text],
  );
}

/** O(n) Indices 0..n-1 printed at most every `room` pixels, always the first. */
const spaced = (n: number, cell: number, room: number): number[] => {
  const every = Math.max(1, Math.ceil(room / cell));
  return Array.from({ length: n }, (_, k) => k).filter((k) => k % every === 0);
};

/** O(rows + cols) The column indices under the grid and the row indices on its left. */
function ticksOf(g: GridGeometry): VNode[] {
  if (!g.ticks) return [];
  const bottom = g.top + g.rows * g.cell;
  const label = (k: number): string => String(k + g.tickStart);
  const cols = spaced(g.cols, g.cell, TICK_ROOM + String(g.cols).length * 6).map((j) =>
    monoText(
      {
        x: g.left + (j + 0.5) * g.cell,
        y: bottom + TICK_H - 2,
        "text-anchor": "middle",
        fill: TEXT_MUTED,
      },
      label(j),
    ),
  );
  const rows = spaced(g.rows, g.cell, TICK_ROOM).map((i) => {
    const box = cellBoxOf(g, i, 0);
    return monoText(
      { x: g.left - 6, y: box.y + box.h / 2 + 4, "text-anchor": "end", fill: TEXT_MUTED },
      label(i),
    );
  });
  return [h("g", { "data-ticks": "" }, [...cols, ...rows])];
}

/** O(1) The axis titles: x under the grid (and its ticks), y turned up on the left. */
function titlesOf(g: GridGeometry, height: number): VNode[] {
  const out: VNode[] = [];
  const bottom = g.top + g.rows * g.cell + (g.ticks ? TICK_H : 0);
  if (g.xTitle !== "") {
    const x = g.left + (g.cols * g.cell) / 2;
    out.push(
      uiText(
        { x, y: Math.min(bottom + TITLE - 2, height - 4), "text-anchor": "middle", fill: TEXT_INK },
        g.xTitle,
      ),
    );
  }
  if (g.yTitle !== "") {
    const y = g.top + (g.rows * g.cell) / 2;
    const x = g.left - (g.ticks ? rowIndexWidth(g.rows, g.tickStart) : 0) - TITLE + 4;
    out.push(
      uiText(
        {
          x,
          y,
          "text-anchor": "middle",
          fill: TEXT_INK,
          transform: `rotate(-90 ${String(x)} ${String(y)})`,
        },
        g.yTitle,
      ),
    );
  }
  return out;
}

/**
 * O(rows * cols) A discrete lattice of square cells; `cellLabel` is evaluated at each cell with 0-based `i` (row) and
 * `j` (column), and `cellFill` lights the cells where it is nonzero. Rows count from the top, or from the bottom with
 * `origin: bottom`.
 */
export function renderGrid(props: Props, ctx: RenderCtx): VNode[] {
  const g = gridGeometry(props, ctx);
  const scene: Scene = {
    g,
    label: asString(props["cellLabel"], ""),
    fill: asString(props["cellFill"], ""),
    tone: toneColor(props["tone"], ["accent", "tension", "muted", "ink"], "accent"),
    ctx,
  };
  const cells = Array.from({ length: g.rows * g.cols }, (_, k) =>
    cellNode(Math.floor(k / g.cols), k % g.cols, scene),
  );
  const id = asString(props["id"], "grid");
  return [
    h("g", { "data-key": id, "data-primitive": "grid", "data-id": id }, [
      ...cells,
      ...ticksOf(g),
      ...titlesOf(g, ctx.height),
    ]),
  ];
}
