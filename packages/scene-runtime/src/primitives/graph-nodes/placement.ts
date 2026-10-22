import type { Props } from "../../props/read.js";
import { MARGIN, planAt } from "./draw.js";
import { parseGraph } from "./graph.js";
import { layoutBoxes, type Region } from "./layout.js";
import { NODE_WIDTHS } from "./measure.js";

/** A canvas this much wider than tall lays a long chain out left to right. */
export const WIDE_RATIO = 1.2;

/** O(1) True when the canvas is wide enough to run a graph left to right. */
export const isWide = (width: number, height: number): boolean => width >= WIDE_RATIO * height;

/**
 * O(W x (V^2 + E)) True when the graph of `props` fits left to right in a canvas `width` by `height`, at some node width.
 * Callouts then go in a band under it rather than a column beside it (a column would cross the chain's leaders).
 */
export function fitsLeftToRight(props: Props, width: number, height: number): boolean {
  let graph;
  try {
    graph = parseGraph(props);
  } catch {
    return false;
  }
  const region: Region = { x: MARGIN, y: MARGIN, w: width - 2 * MARGIN, h: height - 2 * MARGIN };
  if (region.w <= 0 || region.h <= 0) return false;
  return NODE_WIDTHS.LR.some(
    (maxW) => layoutBoxes(planAt(graph, maxW), "LR", region) !== undefined,
  );
}
