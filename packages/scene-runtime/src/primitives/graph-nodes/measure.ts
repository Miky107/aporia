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

/** Lines a node label may wrap to before its last line is ellipsized (a last resort, at phone width). */
export const MAX_LABEL_LINES = 3;

/** O(n) Size of a node label in a box at most `maxW` wide: wrapped to up to three lines, ellipsized only past them. */
export function measureLabel(label: string, maxW: number = NODE_MAX_W): Sized {
  const maxChars = charsFitting(maxW - 2 * TEXT_PAD_X, CHAR_W);
  const wrapped = wrapLines(label, maxChars, MAX_LABEL_LINES);
  const lines = wrapped.length === 0 ? [""] : wrapped;
  const longest = Math.max(...lines.map((line) => line.length));
  return {
    w: clamp(longest * CHAR_W + 2 * TEXT_PAD_X, NODE_MIN_W, maxW),
    h: lines.length * LINE_H + 2 * TEXT_PAD_Y,
    lines,
  };
}

/**
 * Widest node boxes to try in each orientation, widest first: wide boxes keep labels on one or two lines top to bottom,
 * narrower ones let a long chain run left to right. Labels wrap to three lines before any is shortened.
 */
export const NODE_WIDTHS: Readonly<Record<"TB" | "LR", readonly number[]>> = {
  TB: [220, 180, 150, 120],
  LR: [160, 140, 120, 100],
};
