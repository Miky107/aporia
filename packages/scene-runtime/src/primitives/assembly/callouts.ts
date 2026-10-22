import { h, type VNode } from "../../vdom/index.js";
import { charsFitting, wrapLines } from "../shared/ellipsis.js";
import { color, SURFACE, TEXT_INK, TEXT_MUTED } from "../shared/tones.js";
import { uiText } from "../shared/text.js";
import { drawBand } from "./callout-band.js";
import type { Box } from "../shared/boxes.js";
import type { Bounds, Pt } from "./geometry.js";
import { routeOf } from "./route.js";

export type CalloutSide = "left" | "right" | "below";

/** A callout ready to place: its number, resolved text, where its leader lands and which column it uses. */
export interface CalloutItem {
  readonly n: number;
  /** The piece the callout names, so a host can light the pair together. */
  readonly target: string;
  readonly text: string;
  readonly anchor: Pt;
  /** The column beside the drawing, or the band under it (a wide graph laid out left to right). */
  readonly side: CalloutSide;
  readonly hot: boolean;
  readonly dim: boolean;
  /** The text follows the params (it has variants): hosts list it as a state readout. */
  readonly readout?: boolean | undefined;
  /** A second, quieter line under the label. */
  readonly sub?: string | undefined;
  /** No leader: the target has no point in this region (a whole primitive, an object drawn by a host). */
  readonly free?: boolean | undefined;
}

export const BADGE_R = 9;
/** Distance from the badge centre to the near edge of its text. */
export const TEXT_GAP = 14;
/** Column width a callout's text cannot use: the badge (2px off the edge), the gap after it, and a margin at the end. */
const TEXT_INSET = BADGE_R + TEXT_GAP + 6;
const FONT = 12;
/** Estimated advance of 12px semibold UI text. */
export const CHAR_W = 6.9;
/** Estimated advance of the 11px regular sub text. */
export const SUB_CHAR_W = 6.25;
export const LINE_H = 15;
/** Most lines a sub may wrap to when the column has room for them; fewer when it does not. */
export const MAX_SUB_LINES = 4;
/** Most lines a sub may take in a tall column with few callouts, so a long note is read whole. */
const ROOMY_SUB_LINES = 6;
const SLOT_PAD = 10;
export const MAX_LINES = 3;
/** A column never shrinks below this many characters of label. */
const MIN_CHARS = 8;
/** A label up to this long stays on one line; a longer one wraps, never onto a line shorter than this. */
const ONE_LINE = 22;
/** A sub up to this long stays on one line; a longer one wraps onto up to MAX_SUB_LINES. */
const SUB_ONE_LINE = 26;

/** O(1) Characters per line a text of `length` asks for: all of it when short, else an even share of `lines` lines. */
const charsFor = (length: number, short: number, lines: number): number =>
  length <= short ? length : Math.max(short, Math.ceil(length / lines) + 3);

/**
 * O(n) The pixel width a column needs: the longest label on one line, or an even share of three lines when it would wrap;
 * a quieter sub wraps onto up to four lines, so a long one never widens the column much. 0 when the column holds no callout.
 */
export function columnNeed(texts: readonly string[], subs: readonly string[] = []): number {
  if (texts.length === 0 && subs.length === 0) return 0;
  const label =
    Math.max(MIN_CHARS, ...texts.map((t) => charsFor(t.length, ONE_LINE, MAX_LINES))) * CHAR_W;
  const sub =
    Math.max(0, ...subs.map((t) => charsFor(t.length, SUB_ONE_LINE, MAX_SUB_LINES))) * SUB_CHAR_W;
  return BADGE_R * 2 + TEXT_GAP + Math.max(label, sub);
}

export interface Placed extends CalloutItem {
  readonly lines: readonly string[];
  /** The `sub` text wrapped to the column (at most two lines), empty when there is none. */
  readonly quiet: readonly string[];
  readonly y: number;
}

/** Text rows a placed callout takes: its wrapped label and its wrapped sub lines. */
const rowsOf = (it: Pick<Placed, "lines" | "quiet">): number => it.lines.length + it.quiet.length;

const slot = (lines: number): number => lines * LINE_H + SLOT_PAD;

/** O(n) Ys as close to their anchors as possible, a slot apart, inside the column (top pass, then bottom pass). */
function spread(
  items: readonly { readonly want: number; readonly lines: number }[],
  column: Bounds,
): number[] {
  const top = column.y + BADGE_R + 2;
  const ys: number[] = [];
  items.forEach((it, i) => {
    const prev = items[i - 1];
    const min =
      prev === undefined ? top : (ys[i - 1] ?? top) + (slot(prev.lines) + slot(it.lines)) / 2;
    ys.push(Math.max(it.want, min));
  });
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it === undefined) continue;
    const next = items[i + 1];
    const max =
      next === undefined
        ? column.y + column.h - (it.lines - 1) * LINE_H - 4
        : (ys[i + 1] ?? 0) - (slot(it.lines) + slot(next.lines)) / 2;
    ys[i] = Math.max(Math.min(ys[i] ?? top, max), top);
  }
  return ys;
}

/** O(1) Lines each sub may take in a column `height` tall holding `count` callouts: at least two, at most six. */
export const subLinesFor = (height: number, count: number): number =>
  Math.min(
    ROOMY_SUB_LINES,
    Math.max(2, Math.floor((height / Math.max(count, 1) - SLOT_PAD) / LINE_H) - 1),
  );

/**
 * O(n x text) Whether callouts with these labels and subs, wrapped to a column `width` wide, stack inside
 * `height` with their sub lines whole: the test that keeps a narrow column narrow only when nothing is cut.
 */
export function fitsColumn(
  items: readonly { readonly label: string; readonly sub: string }[],
  width: number,
  height: number,
): boolean {
  const w = width - TEXT_INSET;
  const max = charsFitting(w, CHAR_W);
  const subMax = charsFitting(w, SUB_CHAR_W);
  const lines = subLinesFor(height, items.length);
  const rows = items.reduce(
    (sum, it) =>
      sum +
      wrapLines(it.label, max, Number.MAX_SAFE_INTEGER).length +
      wrapLines(it.sub, subMax, Number.MAX_SAFE_INTEGER).length,
    0,
  );
  const cut = items.some(
    (it) =>
      wrapLines(it.label, max, Number.MAX_SAFE_INTEGER).length > MAX_LINES ||
      wrapLines(it.sub, subMax, Number.MAX_SAFE_INTEGER).length > lines,
  );
  return !cut && rows * LINE_H + items.length * SLOT_PAD <= height - 24;
}

/** O(n log n) One column's callouts, ordered by anchor height so leaders do not cross, wrapped to its width. */
function placeColumn(items: readonly CalloutItem[], column: Bounds): Placed[] {
  const max = charsFitting(column.w - TEXT_INSET, CHAR_W);
  const subMax = charsFitting(column.w - TEXT_INSET, SUB_CHAR_W);
  const subLines = subLinesFor(column.h, items.length);
  const sorted = [...items]
    .sort((a, b) => a.anchor.y - b.anchor.y)
    .map((it) => ({
      ...it,
      lines: wrapLines(it.text, max, MAX_LINES),
      quiet: wrapLines(it.sub ?? "", subMax, subLines),
    }));
  const ys = spread(
    sorted.map((it) => ({ want: it.anchor.y, lines: rowsOf(it) })),
    column,
  );
  return sorted.map((it, i) => ({ ...it, y: ys[i] ?? column.y }));
}

/** O(1) Where a leader leaves the badge at `bx`: its side toward the piece, or (`up`) its top for a band under the drawing. */
const leaderStart = (it: Placed, bx: number, up: boolean): Pt =>
  up
    ? { x: bx, y: it.y - BADGE_R }
    : { x: bx + (Math.sign(it.anchor.x - bx) || 1) * BADGE_R, y: it.y };

/** How a leader leaves its badge: from its top (`up`, a band), and the drawn boxes it must go around, by the gutter at `gutterX`. */
export interface Via {
  readonly up?: boolean;
  readonly obstacles?: readonly Box[] | undefined;
  readonly gutterX?: number;
}

/** O(obstacles) The leader's points: straight, or bent around the boxes in its way. */
function leaderPoints(it: Placed, bx: number, via: Via): string {
  const from = leaderStart(it, bx, via.up === true);
  const boxes = via.up === true ? [] : (via.obstacles ?? []);
  const points =
    boxes.length === 0 ? [from, it.anchor] : routeOf(from, it.anchor, boxes, via.gutterX ?? from.x);
  return points.map((p) => `${String(p.x)},${String(p.y)}`).join(" ");
}

/** O(obstacles) The leader to the piece, its anchor dot and the numbered badge. */
export function marker(it: Placed, bx: number, ink: string, via: Via = {}): VNode[] {
  const leader = h("polyline", {
    points: leaderPoints(it, bx, via),
    fill: "none",
    stroke: ink,
    "stroke-width": it.hot ? 1 : 0.7,
    "stroke-opacity": it.hot ? 1 : 0.75,
  });
  const dot = h("circle", {
    cx: it.anchor.x,
    cy: it.anchor.y,
    r: 2.4,
    fill: ink,
    stroke: SURFACE,
    "stroke-width": 1,
  });
  const badge = h("circle", {
    cx: bx,
    cy: it.y,
    r: BADGE_R,
    fill: ink,
    stroke: SURFACE,
    "stroke-width": 1,
  });
  const number = uiText(
    {
      x: bx,
      y: it.y + 3.6,
      "text-anchor": "middle",
      "font-size": 10,
      "font-weight": 700,
      fill: SURFACE,
    },
    String(it.n),
  );
  return it.free === true ? [badge, number] : [leader, dot, badge, number];
}

/**
 * O(L) The muted sub lines under the label, when the callout has a sub. Column text sits on clear ground, so it carries no
 * halo: a halo in the surface colour reads as a glow wherever the ground differs.
 */
function quietLines(it: Placed, tx: number): VNode[] {
  return it.quiet.map((line, i) =>
    uiText(
      {
        x: tx,
        y: it.y + 4 + (it.lines.length + i) * LINE_H,
        "text-anchor": it.side === "left" ? "end" : "start",
        "font-size": FONT - 1,
        fill: TEXT_MUTED,
      },
      line,
    ),
  );
}

/** O(L) The wrapped label lines beside the badge, then the sub line. */
export function labelLines(it: Placed, tx: number): VNode[] {
  const label = it.lines.map((line, i) =>
    uiText(
      {
        x: tx,
        y: it.y + 4 + i * LINE_H,
        "text-anchor": it.side === "left" ? "end" : "start",
        "font-size": FONT,
        "font-weight": it.dim ? 500 : 600,
        fill: TEXT_INK,
      },
      line,
    ),
  );
  return [...label, ...quietLines(it, tx)];
}

/** The group of one callout, keyed and named for hosts: its target and, when it follows the params, its text. */
export const calloutGroup = (it: Placed, key: string, children: VNode[]): VNode =>
  h(
    "g",
    {
      "data-key": `${key}-callout-${String(it.n)}`,
      "data-callout": String(it.n),
      "data-target": it.target,
      ...(it.readout ? { "data-readout": it.text } : {}),
    },
    children,
  );

/** The ink of a badge and leader: accent when lit, muted for a stage not reached yet, else ink. */
export const inkOf = (it: Pick<CalloutItem, "hot" | "dim">): string =>
  it.hot ? color("accent") : it.dim ? TEXT_MUTED : TEXT_INK;

function drawOne(
  it: Placed,
  column: Bounds,
  key: string,
  obstacles: readonly Box[] | undefined,
): VNode {
  const left = it.side === "left";
  const bx = left ? column.x + column.w - BADGE_R - 2 : column.x + BADGE_R + 2;
  const tx = left ? bx - TEXT_GAP : bx + TEXT_GAP;
  // A stage not reached yet mutes its badge and leader only: the label keeps full ink, so it never reads as disabled.
  const gutterX = left ? column.x + column.w + 2 : column.x - 2;
  return calloutGroup(it, key, [
    ...marker(it, bx, inkOf(it), { obstacles, gutterX }),
    ...labelLines(it, tx),
  ]);
}

/** O(n log n) Numbered badges in the side columns with leaders to their pieces; badges and text never overlap. */
export function drawCallouts(
  items: readonly CalloutItem[],
  columns: {
    readonly left: Bounds;
    readonly right: Bounds;
    readonly below?: Bounds;
    /** Drawn boxes the leaders go around (a structure's nodes); none for the other landings. */
    readonly obstacles?: readonly Box[];
  },
  key: string,
): VNode[] {
  const band = columns.below
    ? drawBand(
        items.filter((it) => it.side === "below"),
        columns.below,
        key,
      )
    : [];
  return [
    ...band,
    ...(["left", "right"] as const).flatMap((side) => {
      const column = columns[side];
      return placeColumn(
        items.filter((it) => it.side === side),
        column,
      ).map((it) => drawOne(it, column, key, columns.obstacles));
    }),
  ];
}
