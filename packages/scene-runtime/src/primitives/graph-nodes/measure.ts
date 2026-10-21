import { charsFitting, wrapLines } from "../shared/ellipsis.js";

export const NODE_MIN_W = 56;
export const NODE_MAX_W = 150;
export const TEXT_PAD_X = 8;
export const TEXT_PAD_Y = 6;
export const LINE_H = 16;
/** Average advance of 12px UI text, rounded up so wrapped lines never overflow their box. */
const CHAR_W = 7.2;
const DUMMY = 6;

/** A box size and the lines of text it holds. */
export interface Sized {
  readonly w: number;
  readonly h: number;
  readonly lines: readonly string[];
}

export const ZERO_SIZE: Sized = { w: 0, h: 0, lines: [] };
/** Crossing points of long edges: invisible, but they hold their place in a layer. */
export const DUMMY_SIZE: Sized = { w: DUMMY, h: DUMMY, lines: [] };

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);

/** O(n) Size of a node label: one line when it fits the widest box, else two lines with the last ellipsized. */
export function measureLabel(label: string): Sized {
  const maxChars = charsFitting(NODE_MAX_W - 2 * TEXT_PAD_X, CHAR_W);
  const wrapped = wrapLines(label, maxChars, label.length <= maxChars ? 1 : 2);
  const lines = wrapped.length === 0 ? [""] : wrapped;
  const longest = Math.max(...lines.map((line) => line.length));
  return {
    w: clamp(longest * CHAR_W + 2 * TEXT_PAD_X, NODE_MIN_W, NODE_MAX_W),
    h: lines.length * LINE_H + 2 * TEXT_PAD_Y,
    lines,
  };
}
