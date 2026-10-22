import type { Box } from "../shared/boxes.js";
import { ZERO_SIZE, type Sized } from "./measure.js";
import type { Plan } from "./plan.js";

export type Orientation = "TB" | "LR";

export interface Region {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Tightest gap between layers: an edge label (10px text, 3px clearance on each side) still fits in it. */
export const GAP_MAIN_MIN = 20;
export const GAP_MAIN_MAX = 140;
/** Smallest and widest gap between the boxes of one layer; a layer with room spreads to the widest. */
export const GAP_CROSS = 16;
export const GAP_CROSS_MAX = 120;

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
const mainOf = (s: Sized, tb: boolean): number => (tb ? s.h : s.w);
const crossOf = (s: Sized, tb: boolean): number => (tb ? s.w : s.h);

/** O(1) A box placed by its main coordinate along the flow (down for TB, right for LR) and its cross coordinate. */
function boxAt(tb: boolean, main: number, cross: number, s: Sized): Box {
  return tb ? { x: cross, y: main, w: s.w, h: s.h } : { x: main, y: cross, w: s.w, h: s.h };
}

/** O(L) The gap that spreads the layers over the span, or undefined when even the tightest gap (`min`) does not fit. */
function gapFor(thick: readonly number[], span: number, min: number): number | undefined {
  if (thick.length <= 1) return 0;
  const room = (span - sum(thick)) / (thick.length - 1);
  return room < min ? undefined : Math.min(Math.max(room, min), Math.max(GAP_MAIN_MAX, min));
}

interface Frame {
  readonly tb: boolean;
  readonly sizes: ReadonlyMap<string, Sized>;
  /** Start and length of the cross axis. */
  readonly cross: number;
  readonly span: number;
  readonly boxes: Map<string, Box>;
}

interface Row {
  readonly ids: readonly string[];
  /** Main coordinate of the band the row sits in, and the band's thickness. */
  readonly main: number;
  readonly thick: number;
}

/** O(L) The gap between the boxes of one layer: the room left over, spread evenly, within GAP_CROSS..GAP_CROSS_MAX. */
function crossGap(cells: readonly Sized[], span: number, tb: boolean): number {
  if (cells.length <= 1) return 0;
  const room = (span - sum(cells.map((s) => crossOf(s, tb)))) / (cells.length - 1);
  return Math.min(Math.max(room, GAP_CROSS), GAP_CROSS_MAX);
}

/** O(V) One layer spread along the cross axis and centred there; false when even the tightest packing is wider than the frame. */
function placeRow(row: Row, frame: Frame): boolean {
  const { tb, sizes, span, boxes } = frame;
  const cells = row.ids.map((id) => sizes.get(id) ?? ZERO_SIZE);
  const gap = crossGap(cells, span, tb);
  const used = sum(cells.map((s) => crossOf(s, tb))) + gap * Math.max(cells.length - 1, 0);
  if (used > span) return false;
  let c = frame.cross + (span - used) / 2;
  row.ids.forEach((id, i) => {
    const s = cells[i] ?? ZERO_SIZE;
    boxes.set(id, boxAt(tb, row.main + (row.thick - mainOf(s, tb)) / 2, c, s));
    c += crossOf(s, tb) + gap;
  });
  return true;
}

/** O(V) The thickness of each layer along the main axis: its tallest box (widest in LR). */
function thicknessOf(plan: Plan, tb: boolean): number[] {
  return plan.layers.map((row) =>
    Math.max(0, ...row.map((id) => mainOf(plan.sizes.get(id) ?? ZERO_SIZE, tb))),
  );
}

/** Where the first layer starts along the main axis, and the gap between layers. */
interface Stack {
  readonly gap: number;
  readonly start: number;
}

/** O(V) Stacks the layers along the main axis from `stack.start`; false when one of them does not fit across. */
function stackLayers(
  layers: Plan["layers"],
  thick: readonly number[],
  stack: Stack,
  frame: Frame,
): boolean {
  let main = stack.start;
  for (let l = 0; l < layers.length; l += 1) {
    const t = thick[l] ?? 0;
    if (!placeRow({ ids: layers[l] ?? [], main, thick: t }, frame)) return false;
    main += t + stack.gap;
  }
  return true;
}

/**
 * O(V) Boxes of every node and dummy in one orientation; undefined when the layers do not fit the region with at least
 * `minGap` between them (room for the edge labels).
 */
export function layoutBoxes(
  plan: Plan,
  orientation: Orientation,
  region: Region,
  minGap: number = GAP_MAIN_MIN,
): Map<string, Box> | undefined {
  const tb = orientation === "TB";
  const mainSpan = tb ? region.h : region.w;
  const thick = thicknessOf(plan, tb);
  const gap = gapFor(thick, mainSpan, minGap);
  if (gap === undefined) return undefined;
  const total = sum(thick) + gap * Math.max(thick.length - 1, 0);
  if (total > mainSpan) return undefined;
  const boxes = new Map<string, Box>();
  const frame: Frame = {
    tb,
    sizes: plan.sizes,
    cross: tb ? region.x : region.y,
    span: tb ? region.w : region.h,
    boxes,
  };
  const start = (tb ? region.y : region.x) + (mainSpan - total) / 2;
  return stackLayers(plan.layers, thick, { gap, start }, frame) ? boxes : undefined;
}

/** O(V) The first orientation, in order, whose layout fits the region with at least `minGap` between layers. */
export function fitGraph(
  plan: Plan,
  orientations: readonly Orientation[],
  region: Region,
  minGap: number = GAP_MAIN_MIN,
): { readonly orientation: Orientation; readonly boxes: Map<string, Box> } | undefined {
  for (const orientation of orientations) {
    const boxes = layoutBoxes(plan, orientation, region, minGap);
    if (boxes) return { orientation, boxes };
  }
  return undefined;
}
