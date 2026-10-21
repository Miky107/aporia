import { RenderError } from "../../props/read.js";
import { CHAR_W, PAD } from "../text-frame/layout.js";
import { nodeOf, type Tree, type TreeNode } from "./structure.js";

export const BOX_H = 24;
export const BOX_PAD = 8;
/** Space between neighbouring leaf boxes; with the box width it fixes the leaf slot. */
export const GAP = 12;
export const MIN_BOX = 40;
/** Room under each box for the `(+k)` mark of a folded node. */
export const MARK_H = 18;
const MIN_ROW = 36;
const MAX_ROW = 120;
/** Widest distance between neighbouring leaf slots, so a small tree spreads over the canvas without very wide gaps. */
const MAX_STEP = 150;

export interface Placed {
  /** Horizontal centre of the box. */
  readonly cx: number;
  /** Top edge of the box. */
  readonly top: number;
  /** Children folded away below the collapse limit (non-zero only for nodes at the limit). */
  readonly hidden: number;
}

export interface Layout {
  readonly boxW: number;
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
  /** Horizontal position in leaf slots: leaves take consecutive slots, parents the middle of their children. */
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

/**
 * Widest box that keeps every leaf slot inside the canvas, capped at the widest label. Same-depth boxes are at least
 * one slot (box + GAP) apart because subtrees at one depth occupy disjoint leaf ranges, so they never overlap.
 */
function boxWidth(shown: readonly TreeNode[], leaves: number, area: number): number {
  const cap = Math.floor((area - (leaves - 1) * GAP) / leaves);
  if (cap < MIN_BOX) throw new RenderError("tree is too wide for the canvas");
  const natural = Math.max(...shown.map((n) => n.label.length * CHAR_W)) + 2 * BOX_PAD;
  return Math.min(Math.max(natural, MIN_BOX), cap);
}

/** Distance between neighbouring leaf slots: the rest of the width shared out, at most MAX_STEP and never tighter than box + GAP. */
function leafStep(leaves: number, boxW: number, area: number): number {
  const spread = leaves > 1 ? (area - boxW) / (leaves - 1) : boxW + GAP;
  return Math.min(MAX_STEP, Math.max(boxW + GAP, spread));
}

/** Vertical rows: spread over the height up to MAX_ROW apart, centred; too deep to keep MIN_ROW apart is an error. */
function rowsOf(depth: number, height: number): { top: number; step: number } {
  const avail = height - 2 * PAD - BOX_H - MARK_H;
  if (avail < 0 || (depth > 0 && avail / depth < MIN_ROW))
    throw new RenderError("tree is too deep for the canvas");
  const step = depth === 0 ? 0 : Math.min(MAX_ROW, avail / depth);
  return { top: PAD + (avail - depth * step) / 2, step };
}

/** O(V) Top-down tidy layout of the shown nodes (root at the top). */
export function layoutTree(tree: Tree, limit: number, width: number, height: number): Layout {
  const walk: Walk = { tree, limit, slots: new Map(), next: 0 };
  slotsOf(walk, tree.root);
  const shown = shownOf(tree, limit);
  const area = width - 2 * PAD;
  const boxW = boxWidth(shown, walk.next, area);
  const step = leafStep(walk.next, boxW, area);
  const left = PAD + (area - ((walk.next - 1) * step + boxW)) / 2;
  const rows = rowsOf(Math.max(...shown.map((n) => n.depth)), height);
  const at = new Map(
    shown.map((n): [string, Placed] => [
      n.id,
      {
        cx: left + (walk.slots.get(n.id) ?? 0) * step + boxW / 2,
        top: rows.top + n.depth * rows.step,
        hidden: n.depth < limit ? 0 : n.children.length,
      },
    ]),
  );
  return { boxW, at };
}
