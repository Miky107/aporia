import type { Box } from "../shared/boxes.js";
import { charsFitting, wrapLines } from "../shared/ellipsis.js";
import type { MapEdge, MapNode } from "./graph.js";

/** Average advance of the 12.5px UI body text, in px. */
export const CHAR = 6.4;
export const BODY_SIZE = 12.5;
/** Distance between wrapped body lines. */
export const TEXT_LINE = 16;
/** Baseline of the role title, from the box top. */
export const TITLE_Y = 18;
/** Room the role title takes above the body. */
const TITLE_H = 28;
const BOTTOM = 10;
/** Horizontal inset of the body text. */
export const INSET = 12;
const MAX_W = 210;
/** Widest a column box grows to when MAX_W would cut its text in a short region. */
const WIDE_W = 340;
const WIDEN_STEP = 30;
const MIN_W = 6;
/** Gap between lanes, wide enough to hold an arrow. */
const LANE_GAP = 36;
/** Gap between neighbouring boxes inside a lane. */
const BOX_GAP = 26;
/** Narrowest column that keeps the three Toulmin columns side by side. */
const MIN_COLUMN = 130;
/** Most body lines a box grows to before its text ends in an ellipsis; fewer when the region is short. */
const MOST_LINES = 8;
/** A box shorter than this shows only its role title (the text stays in the tooltip). */
export const FULL_MIN_H = TITLE_H + TEXT_LINE;

export interface Placed {
  readonly box: Box;
  /** Wrapped body lines; empty when the box is too short for them. */
  readonly lines: readonly string[];
}

/**
 * Toulmin lanes: grounds (and rebuttals against a ground) on the left, the claim with its warrants (and rebuttals
 * against a warrant) in the middle, rebuttals against the claim on the right. Empty lanes are dropped.
 */
export function lanesOf(nodes: readonly MapNode[], edges: readonly MapEdge[]): string[][] {
  const roles = new Map(nodes.map((n) => [n.id, n.role]));
  const against = new Map(
    edges.filter((e) => e.kind === "rebut").map((e) => [e.from, roles.get(e.to)] as const),
  );
  const lanes: [string[], string[], string[]] = [[], [], []];
  for (const node of nodes) lanes[laneOf(node, against.get(node.id))].push(node.id);
  return lanes.filter((lane) => lane.length > 0);
}

function laneOf(node: MapNode, target: MapNode["role"] | undefined): 0 | 1 | 2 {
  if (node.role === "ground") return 0;
  if (node.role !== "rebuttal") return 1;
  if (target === "ground") return 0;
  return target === "warrant" || target === "rebuttal" ? 1 : 2;
}

const heightFor = (lines: number): number => TITLE_H + Math.max(lines, 1) * TEXT_LINE + BOTTOM;
const widthFor = (room: number, count: number, gap: number): number =>
  Math.max(Math.min(MAX_W, (room - (count - 1) * gap) / Math.max(count, 1)), MIN_W);
const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(Math.max(v, lo), Math.max(lo, hi));

interface Sized {
  readonly w: number;
  readonly h: number;
  readonly lines: readonly string[];
}

/** O(V) Each box at its width with its text wrapped into at most `most` lines; the box grows with the text. */
function sizeAll(
  widths: ReadonlyMap<string, number>,
  texts: ReadonlyMap<string, string>,
  most: number,
): Map<string, Sized> {
  return new Map(
    [...widths].map(([id, w]) => {
      const lines = wrapLines(texts.get(id) ?? "", charsFitting(w - 2 * INSET, CHAR), most);
      return [id, { w, h: heightFor(lines.length), lines }] as const;
    }),
  );
}

type Extent = (sized: ReadonlyMap<string, Sized>) => number;

/** O(V·MOST_LINES) The most lines per box that still fit the height; at one line the boxes shrink to fit. */
function fitted(
  widths: ReadonlyMap<string, number>,
  texts: ReadonlyMap<string, string>,
  extent: Extent,
  height: number,
): Map<string, Sized> {
  for (let most = MOST_LINES; most > 1; most -= 1) {
    const sized = sizeAll(widths, texts, most);
    if (extent(sized) <= height) return sized;
  }
  const sized = sizeAll(widths, texts, 1);
  const scale = Math.min(1, height / Math.max(extent(sized), 1));
  if (scale >= 1) return sized;
  return new Map(
    [...sized].map(([id, s]) => {
      const h = Math.max(s.h * scale, MIN_W);
      return [id, { w: s.w, h, lines: h < FULL_MIN_H ? [] : s.lines }] as const;
    }),
  );
}

interface Region {
  readonly width: number;
  readonly height: number;
  /** The lane holding the claim: its stack is centred, the other lanes centre on the claim. */
  readonly middle: readonly string[];
}

const heightOf = (sized: ReadonlyMap<string, Sized>, id: string): number =>
  sized.get(id)?.h ?? MIN_W;
/** Gap between stacked boxes: the claim's lane keeps room for the arrow from its warrants. */
const gapIn = (lane: readonly string[], region: Region): number =>
  lane === region.middle ? LANE_GAP : BOX_GAP;
const stackOf = (lane: readonly string[], sized: ReadonlyMap<string, Sized>, gap: number): number =>
  lane.reduce((sum, id) => sum + heightOf(sized, id), 0) + (lane.length - 1) * gap;

/** O(V) Lanes as columns: each stacks its boxes; the side columns centre on the claim, the first box of the middle. */
function columns(
  lanes: readonly string[][],
  texts: ReadonlyMap<string, string>,
  region: Region,
): Map<string, Placed> {
  const { width, height, middle } = region;
  const slot = (width - (lanes.length - 1) * LANE_GAP) / lanes.length;
  const extent: Extent = (s) =>
    Math.max(...lanes.map((lane) => stackOf(lane, s, gapIn(lane, region))));
  const widthsAt = (w: number): Map<string, number> =>
    new Map(lanes.flat().map((id) => [id, w] as const));
  let w = widthFor(slot, 1, 0);
  const limit = Math.min(slot, WIDE_W);
  while (w < limit && extent(sizeAll(widthsAt(w), texts, MOST_LINES)) > height)
    w = Math.min(limit, w + WIDEN_STEP);
  const widths = widthsAt(w);
  const sized = fitted(widths, texts, extent, height);
  const middleTop = Math.max((height - stackOf(middle, sized, LANE_GAP)) / 2, 0);
  const anchor = middleTop + heightOf(sized, middle[0] ?? "") / 2;
  const placed = new Map<string, Placed>();
  lanes.forEach((lane, i) => {
    const gap = gapIn(lane, region);
    const total = stackOf(lane, sized, gap);
    let y = clamp(lane === middle ? middleTop : anchor - total / 2, 0, height - total);
    const x = clamp(i * (slot + LANE_GAP) + (slot - w) / 2, 0, width - w);
    for (const id of lane) {
      const s = sized.get(id);
      if (!s) continue;
      placed.set(id, { box: { x, y: Math.min(y, height - s.h), w, h: s.h }, lines: s.lines });
      y += s.h + gap;
    }
  });
  return placed;
}

/** O(V) Lanes as rows, for narrow regions: each row shares the width among its boxes, rows stacked top to bottom. */
function rows(
  lanes: readonly string[][],
  texts: ReadonlyMap<string, string>,
  region: Region,
): Map<string, Placed> {
  const { width, height } = region;
  const widths = new Map(
    lanes.flatMap((lane) => lane.map((id) => [id, widthFor(width, lane.length, BOX_GAP)] as const)),
  );
  const rowH = (lane: readonly string[], s: ReadonlyMap<string, Sized>): number =>
    Math.max(...lane.map((id) => heightOf(s, id)));
  const extent: Extent = (s) =>
    lanes.reduce((sum, lane) => sum + rowH(lane, s), 0) + (lanes.length - 1) * LANE_GAP;
  const sized = fitted(widths, texts, extent, height);
  const placed = new Map<string, Placed>();
  let y = Math.max((height - extent(sized)) / 2, 0);
  for (const lane of lanes) {
    const h = rowH(lane, sized);
    const total =
      lane.reduce((sum, id) => sum + (sized.get(id)?.w ?? 0), 0) + (lane.length - 1) * BOX_GAP;
    let x = Math.max((width - total) / 2, 0);
    for (const id of lane) {
      const s = sized.get(id);
      if (!s) continue;
      const box = {
        x: clamp(x, 0, width - s.w),
        y: clamp(y + (h - s.h) / 2, 0, height - s.h),
        w: s.w,
        h: s.h,
      };
      placed.set(id, { box, lines: s.lines });
      x += s.w + BOX_GAP;
    }
    y += h + LANE_GAP;
  }
  return placed;
}

/**
 * O(V) Boxes of the map in Toulmin lanes: side by side when every lane gets at least MIN_COLUMN, else stacked as rows.
 * A box is as tall as its wrapped text; only a region too short for every line cuts the text (with an ellipsis).
 */
export function placeMap(
  lanes: readonly string[][],
  texts: ReadonlyMap<string, string>,
  size: { readonly width: number; readonly height: number; readonly claim: string },
): Map<string, Placed> {
  const middle = lanes.find((lane) => lane.includes(size.claim)) ?? lanes[0];
  if (!middle) return new Map();
  const region = { width: size.width, height: size.height, middle };
  const wide = (size.width - (lanes.length - 1) * LANE_GAP) / lanes.length >= MIN_COLUMN;
  return wide ? columns(lanes, texts, region) : rows(lanes, texts, region);
}
