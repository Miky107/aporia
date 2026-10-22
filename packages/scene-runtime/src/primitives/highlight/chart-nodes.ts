import { requireFrame } from "../../frame/index.js";
import { RenderError, type Props } from "../../props/read.js";
import { geometryOf, orientOf, rectOf } from "../bar/geometry.js";
import { barsOf } from "../bar/rows.js";
import { cellBoxOf, gridGeometry } from "../grid/geometry.js";
import { dotsOf } from "../scatter/rows.js";
import type { Box } from "../shared/boxes.js";
import type { RenderCtx } from "../types.js";

/** Padding around a bar or a dot, so the ring does not sit on its edge. */
const MARGIN = 4;
const DOT = 4;
const INDEX = /^\d+$/;
const CELL = /^(\d+),(\d+)$/;

const padded = (box: Box, pad: number): Box => ({
  x: box.x - pad,
  y: box.y - pad,
  w: box.w + 2 * pad,
  h: box.h + 2 * pad,
});

/** O(n) A bar named by its 0-based index or its category (`x` of its row). */
function barBox(p: Props, node: string, ctx: RenderCtx): Box | undefined {
  const bars = barsOf(p, ctx);
  const index = INDEX.test(node) ? Number(node) : bars.findIndex((b) => b.label === node);
  const bar = bars[index];
  if (!bar) return undefined;
  const geometry = geometryOf(requireFrame(ctx.frame, "highlight"), orientOf(p), bars.length);
  const rect = rectOf(geometry, index, bar.value);
  return padded({ x: rect.x, y: rect.y, w: rect.width, h: rect.height }, MARGIN);
}

/** O(n) A dot named by its 0-based index or its label. */
function dotBox(p: Props, node: string, ctx: RenderCtx): Box | undefined {
  const dots = dotsOf(p, ctx);
  const dot = INDEX.test(node) ? dots[Number(node)] : dots.find((d) => d.label === node);
  if (!dot) return undefined;
  const frame = requireFrame(ctx.frame, "highlight");
  const [x, y] = [frame.px(dot.x), frame.py(dot.y)];
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  return padded({ x, y, w: 0, h: 0 }, DOT + MARGIN);
}

/** O(1) A cell named `row,col` (0-based), as the grid lays it out. */
function cellBox(p: Props, node: string, ctx: RenderCtx): Box | undefined {
  const match = CELL.exec(node);
  if (!match) return undefined;
  const [i, j] = [Number(match[1]), Number(match[2])];
  const grid = gridGeometry(p, ctx);
  return i < grid.rows && j < grid.cols ? cellBoxOf(grid, i, j) : undefined;
}

const CHART_NODES: Readonly<
  Record<string, (p: Props, node: string, ctx: RenderCtx) => Box | undefined>
> = {
  bar: barBox,
  scatter: dotBox,
  grid: cellBox,
};

/** Whether a primitive type has parts a highlight can name (bars, dots, cells). */
export const hasChartNodes = (type: unknown): boolean =>
  typeof type === "string" && type in CHART_NODES;

/** O(n) The box of one bar, dot or grid cell; throws a RenderError naming the target when there is no such part. */
export function chartNodeBox(p: Props, node: string, ctx: RenderCtx): Box {
  const find = CHART_NODES[String(p["type"])];
  const box = find?.(p, node, ctx);
  if (!box)
    throw new RenderError(
      `highlight.target ${String(p["id"])}.${node} names no ${String(p["type"])} part`,
    );
  return box;
}
