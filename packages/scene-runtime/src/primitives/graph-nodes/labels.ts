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

interface Pt {
  readonly x: number;
  readonly y: number;
}

/** Clearance kept between an edge label and any line. */
const LINE_GAP = 2;
/** Step, in pixels, at which a line is sampled when testing it against a label box. */
const LINE_STEP = 3;

/** O(len) True when the segment `a b` passes through the rectangle grown by LINE_GAP. */
function crosses(a: Pt, b: Pt, r: Rect): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / LINE_STEP));
  const g = { x: r.x - LINE_GAP, y: r.y - LINE_GAP, w: r.w + 2 * LINE_GAP, h: r.h + 2 * LINE_GAP };
  for (let i = 0; i <= steps; i += 1) {
    const x = a.x + ((b.x - a.x) * i) / steps;
    const y = a.y + ((b.y - a.y) * i) / steps;
    if (x > g.x && x < g.x + g.w && y > g.y && y < g.y + g.h) return true;
  }
  return false;
}

/** O(points) True when any polyline in `lines` passes through `r`. */
export const onAnyLine = (r: Rect, lines: readonly (readonly Pt[])[]): boolean =>
  lines.some((line) => line.slice(1).some((b, i) => crosses(line[i] ?? b, b, r)));

/** An edge label: centred near `at`, pushed along `normal` until it clears the line. */
export interface EdgeLabelSpec extends LabelSpec {
  readonly normal: Pt;
}

/** Distances, in label half-extents, at which an edge label is tried on either side of its line, nearest first. */
const SIDES: readonly number[] = [1, -1, 1.8, -1.8, 2.6, -2.6];
/** Steps along the line, in pixels, tried at each distance. */
const SLIDES: readonly number[] = [0, -16, 16, -32, 32];

/** O(1) Offsets beside the line for a label of `text`: just clear of it along the normal, then further and slid along it. */
function besideOffsets(text: string, n: Pt): Offset[] {
  const reach =
    (Math.abs(n.x) * text.length * CHAR_W) / 2 + (Math.abs(n.y) * LABEL_H) / 2 + LINE_GAP + 1;
  const lift = LABEL_H / 2 - ASCENT;
  return SIDES.flatMap((k) =>
    SLIDES.map((s): Offset => [n.x * reach * k - n.y * s, n.y * reach * k + n.x * s - lift]),
  );
}

/**
 * O(L * C * (N + L + P)) Each edge label beside its own line, clear of the nodes, of the labels placed before it and of
 * every line (`lines`); a label with no clear spot is shortened, then dropped (undefined, in the order of `specs`)
 * rather than drawn across a line.
 */
export function placeEdgeLabels(
  specs: readonly EdgeLabelSpec[],
  nodes: readonly Rect[],
  bounds: Rect,
  lines: readonly (readonly Pt[])[],
): (PlacedLabel | undefined)[] {
  const obstacles: Rect[] = [...nodes];
  return specs.map((spec) => {
    const spot = edgeSpot(spec, obstacles, bounds, lines);
    if (!spot) return undefined;
    obstacles.push(spot.rect);
    return { x: spot.x, y: spot.y, text: spot.text };
  });
}

/** O(C * (N + P)) The first clear spot beside the line, over the shortened forms of the label. */
function edgeSpot(
  spec: EdgeLabelSpec,
  obstacles: readonly Rect[],
  bounds: Rect,
  lines: readonly (readonly Pt[])[],
): Spot | undefined {
  for (const max of lengthsOf(spec.text.length)) {
    const text = ellipsize(spec.text, max);
    for (const [dx, dy] of besideOffsets(text, spec.normal)) {
      const x = spec.at.x + dx;
      const y = spec.at.y + dy;
      const rect = rectOf(x, y, text);
      if (
        inside(rect, bounds) &&
        !obstacles.some((o) => overlaps(rect, o)) &&
        !onAnyLine(rect, lines)
      )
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
