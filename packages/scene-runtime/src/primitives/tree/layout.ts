import { RenderError } from "../../props/read.js";
import { charsFitting, wrapLines } from "../shared/ellipsis.js";
import { nodeOf, type Tree, type TreeNode } from "./structure.js";

/** Average advance of the 12px monospace label, in px. */
export const CHAR_W = 7.2;
export const FONT_SIZE = 12;
/** Distance between wrapped label lines. */
export const LINE_H = 14;
/** Margin between the canvas edge and the drawing. */
const PAD = 12;
/** Height of a one-line box; every extra label line adds LINE_H. */
export const BOX_H = 24;
export const BOX_PAD = 8;
/** Space between neighbouring leaf boxes; with the box width it fixes the leaf slot. */
export const GAP = 12;
export const MIN_BOX = 40;
/** Room under each box (vertical) or after it (horizontal) for the `(+k)` mark of a folded node. */
export const MARK_H = 18;
const MARK_W = 36;
/** A label wraps into at most this many lines; longer text ends in an ellipsis (full text stays in the tooltip). */
const MAX_LINES = 4;
const MIN_ROW = 36;
const MAX_ROW = 120;
/** Widest distance between neighbouring leaf slots, so a small tree spreads over the canvas without very wide gaps. */
const MAX_STEP = 150;
/** Horizontal orientation: narrowest gap between depth columns, widest box and widest column step. */
const MIN_COL_GAP = 24;
const MAX_BOX_W = 200;
const MAX_COL = 240;

/** `vertical`: root at the top, depth grows downwards. `horizontal`: root at the left, depth grows rightwards. */
export type Orientation = "vertical" | "horizontal";

export interface Placed {
  /** Horizontal centre of the box. */
  readonly cx: number;
  /** Top edge of the box. */
  readonly top: number;
  /** Children folded away below the collapse limit (non-zero only for nodes at the limit). */
  readonly hidden: number;
}

export interface Layout {
  readonly orientation: Orientation;
  readonly boxW: number;
  readonly boxH: number;
  /** Wrapped label lines of every shown node. */
  readonly lines: ReadonlyMap<string, readonly string[]>;
  readonly at: ReadonlyMap<string, Placed>;
}

/** The nodes drawn: at most `limit` edges from the root. O(V). */
export const shownOf = (tree: Tree, limit: number): TreeNode[] =>
  tree.order.filter((n) => n.depth <= limit);

interface Span {
  readonly lo: number;
  readonly hi: number;
}

interface Walk {
  readonly tree: Tree;
  readonly limit: number;
  /** Position across the depth axis in leaf slots: leaves take consecutive slots, parents the middle of their children. */
  readonly slots: Map<string, number>;
  next: number;
}

function slotsOf(walk: Walk, id: string): Span {
  const node = nodeOf(walk.tree, id);
  const kids: readonly string[] = node.depth < walk.limit ? node.children : [];
  if (kids.length === 0) {
    const slot = walk.next;
    walk.next += 1;
    walk.slots.set(id, slot);
    return { lo: slot, hi: slot };
  }
  const spans = kids.map((kid) => slotsOf(walk, kid));
  const lo = Math.min(...spans.map((s) => s.lo));
  const hi = Math.max(...spans.map((s) => s.hi));
  walk.slots.set(id, (lo + hi) / 2);
  return { lo, hi };
}

/** Width of the widest one-line label box. */
const naturalWidth = (shown: readonly TreeNode[]): number =>
  Math.max(...shown.map((n) => n.label.length * CHAR_W)) + 2 * BOX_PAD;

/** O(V) Labels wrapped to the box width, and the shared box height that holds the longest of them. */
function wrapAll(shown: readonly TreeNode[], boxW: number): Pick<Layout, "boxH" | "lines"> {
  const chars = Math.max(charsFitting(boxW - 2 * BOX_PAD, CHAR_W), 1);
  const lines = new Map(shown.map((n) => [n.id, wrapLines(n.label, chars, MAX_LINES)] as const));
  const most = Math.max(1, ...[...lines.values()].map((l) => l.length));
  return { lines, boxH: BOX_H + (most - 1) * LINE_H };
}

/** Distance between neighbouring slots: the room shared out, at most `max` and never tighter than `min`. */
function stepOf(count: number, room: number, min: number, max: number): number {
  const spread = count > 1 ? room / (count - 1) : min;
  return Math.min(max, Math.max(min, spread));
}

/** Leading offset that centres `count` slots `step` apart, each `size` long, in `area`. */
const centred = (area: number, count: number, step: number, size: number): number =>
  PAD + (area - ((count - 1) * step + size)) / 2;

/**
 * Root at the top. The box is the widest that keeps every leaf slot inside the canvas, capped at the widest label;
 * same-depth boxes are at least one slot (box + GAP) apart because subtrees at one depth occupy disjoint leaf ranges.
 */
function vertical(shown: readonly TreeNode[], walk: Walk, width: number, height: number): Layout {
  const area = width - 2 * PAD;
  const leaves = walk.next;
  const cap = Math.floor((area - (leaves - 1) * GAP) / leaves);
  if (cap < MIN_BOX) throw new RenderError("tree is too wide for the canvas");
  const boxW = Math.min(Math.max(naturalWidth(shown), MIN_BOX), cap);
  const { boxH, lines } = wrapAll(shown, boxW);
  const step = stepOf(leaves, area - boxW, boxW + GAP, MAX_STEP);
  const left = centred(area, leaves, step, boxW);
  const depth = Math.max(...shown.map((n) => n.depth));
  const avail = height - 2 * PAD - boxH - MARK_H;
  if (avail < 0 || (depth > 0 && avail / depth < MIN_ROW))
    throw new RenderError("tree is too deep for the canvas");
  const row = depth === 0 ? 0 : Math.min(MAX_ROW, avail / depth);
  const top = PAD + (avail - depth * row) / 2;
  const at = new Map(
    shown.map((n): [string, Placed] => [
      n.id,
      {
        cx: left + (walk.slots.get(n.id) ?? 0) * step + boxW / 2,
        top: top + n.depth * row,
        hidden: hiddenOf(n, walk),
      },
    ]),
  );
  return { orientation: "vertical", boxW, boxH, lines, at };
}

/** Root at the left: one column per depth, leaves stacked top to bottom; labels wrap inside the column. */
function horizontal(shown: readonly TreeNode[], walk: Walk, width: number, height: number): Layout {
  const area = width - 2 * PAD - MARK_W;
  const depth = Math.max(...shown.map((n) => n.depth));
  const cap = Math.min(Math.floor((area - depth * MIN_COL_GAP) / (depth + 1)), MAX_BOX_W);
  if (cap < MIN_BOX) throw new RenderError("tree is too deep for the canvas");
  const boxW = Math.min(Math.max(naturalWidth(shown), MIN_BOX), cap);
  const { boxH, lines } = wrapAll(shown, boxW);
  const leaves = walk.next;
  const rows = height - 2 * PAD;
  if (leaves * boxH + (leaves - 1) * GAP > rows)
    throw new RenderError("tree is too wide for the canvas");
  const col = depth === 0 ? 0 : Math.min(MAX_COL, (area - boxW) / depth);
  const left = centred(area, depth + 1, col, boxW);
  const step = stepOf(leaves, rows - boxH, boxH + GAP, MAX_ROW);
  const top = centred(rows, leaves, step, boxH);
  const at = new Map(
    shown.map((n): [string, Placed] => [
      n.id,
      {
        cx: left + n.depth * col + boxW / 2,
        top: top + (walk.slots.get(n.id) ?? 0) * step,
        hidden: hiddenOf(n, walk),
      },
    ]),
  );
  return { orientation: "horizontal", boxW, boxH, lines, at };
}

const hiddenOf = (n: TreeNode, walk: Walk): number =>
  n.depth < walk.limit ? 0 : n.children.length;

/** O(V) Tidy layout of the shown nodes in the given orientation; RenderError when it cannot fit the canvas. */
export function layoutTree(
  tree: Tree,
  limit: number,
  size: { readonly width: number; readonly height: number },
  orientation: Orientation,
): Layout {
  const walk: Walk = { tree, limit, slots: new Map(), next: 0 };
  slotsOf(walk, tree.root);
  const shown = shownOf(tree, limit);
  return orientation === "horizontal"
    ? horizontal(shown, walk, size.width, size.height)
    : vertical(shown, walk, size.width, size.height);
}
