import { ellipsize } from "../shared/ellipsis.js";

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface LabelSpec {
  readonly text: string;
  readonly at: { readonly x: number; readonly y: number };
}

export interface PlacedLabel {
  readonly x: number;
  readonly y: number;
  readonly text: string;
}

interface Spot extends PlacedLabel {
  readonly rect: Rect;
}

/** Estimated advance of 10px UI text; generous enough that a clear label is clear when drawn. */
const CHAR_W = 6.2;
const LABEL_H = 13;
/** The baseline sits this far below the top of the label box. */
const ASCENT = 10;
/** Offsets from the anchor, nearest first: on it, then just beside, then a line or two away. */
const CANDIDATES: readonly (readonly [number, number])[] = [
  [0, 0],
  [0, -12],
  [0, 12],
  [-14, 0],
  [14, 0],
  [0, -24],
  [0, 24],
  [-28, 0],
  [28, 0],
  [-14, -12],
  [14, -12],
  [-14, 12],
  [14, 12],
];

/** O(1) The box of a label centred on `x` with its baseline at `y`. */
const rectOf = (x: number, y: number, text: string): Rect => ({
  x: x - (text.length * CHAR_W) / 2,
  y: y - ASCENT,
  w: text.length * CHAR_W,
  h: LABEL_H,
});

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const inside = (r: Rect, b: Rect): boolean =>
  r.x >= b.x && r.y >= b.y && r.x + r.w <= b.x + b.w && r.y + r.h <= b.y + b.h;

/** O(1) Shortened forms of a label to try, the full text first. */
const lengthsOf = (n: number): number[] =>
  [...new Set([n, Math.ceil(n / 2), 8].map((m) => Math.min(m, n)))].filter((m) => m > 0);

type Offset = readonly [number, number];

/** O(C * (N + L)) The first candidate spot, over the shortened forms, that is inside the bounds and clear of every obstacle. */
function spotFor(
  spec: LabelSpec,
  obstacles: readonly Rect[],
  bounds: Rect,
  candidates: readonly Offset[],
): Spot | undefined {
  for (const max of lengthsOf(spec.text.length)) {
    const text = ellipsize(spec.text, max);
    for (const [dx, dy] of candidates) {
      const x = spec.at.x + dx;
      const y = spec.at.y + dy;
      const rect = rectOf(x, y, text);
      if (inside(rect, bounds) && !obstacles.some((o) => overlaps(rect, o)))
        return { x, y, text, rect };
    }
  }
  return undefined;
}

/**
 * O(L * C * (N + L)) Each label at its first clear spot (the near spots, then `extra` ones such as a lane above a row); a
 * label with no clear spot is dropped rather than drawn over something.
 */
export function placeLabels(
  specs: readonly LabelSpec[],
  nodes: readonly Rect[],
  bounds: Rect,
  extra: readonly Offset[] = [],
): PlacedLabel[] {
  const obstacles: Rect[] = [...nodes];
  const placed: PlacedLabel[] = [];
  const candidates = [...CANDIDATES, ...extra];
  for (const spec of specs) {
    const spot = spotFor(spec, obstacles, bounds, candidates);
    if (spot) {
      obstacles.push(spot.rect);
      placed.push({ x: spot.x, y: spot.y, text: spot.text });
    }
  }
  return placed;
}
