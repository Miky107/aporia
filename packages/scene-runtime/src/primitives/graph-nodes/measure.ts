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
  /** The quieter subtitle lines under the label. */
  readonly sub?: readonly string[];
}

/** Line height and average advance of the 10.5px subtitle text; it wraps to at most two lines. */
export const SUB_LINE_H = 13;
const SUB_CHAR_W = 6.2;
const MAX_SUB_LINES = 2;

export const ZERO_SIZE: Sized = { w: 0, h: 0, lines: [] };
/** Crossing points of long edges: invisible, but they hold their place in a layer. */
export const DUMMY_SIZE: Sized = { w: DUMMY, h: DUMMY, lines: [] };

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);

/** Lines a node label may wrap to before its last line is ellipsized (a last resort, at phone width). */
export const MAX_LABEL_LINES = 3;

/** O(n) The subtitle wrapped to the box, and the width it needs. */
function measureSub(sub: string, maxW: number): { readonly lines: string[]; readonly w: number } {
  if (sub === "") return { lines: [], w: 0 };
  const lines = wrapLines(sub, charsFitting(maxW - 2 * TEXT_PAD_X, SUB_CHAR_W), MAX_SUB_LINES);
  const longest = Math.max(0, ...lines.map((line) => line.length));
  return { lines, w: longest * SUB_CHAR_W + 2 * TEXT_PAD_X };
}

/**
 * O(n) Size of a node label (and its subtitle) in a box at most `maxW` wide: the label wrapped to up to three lines,
 * ellipsized only past them, the subtitle to two smaller lines under it.
 */
export function measureLabel(label: string, maxW: number = NODE_MAX_W, sub = ""): Sized {
  const maxChars = charsFitting(maxW - 2 * TEXT_PAD_X, CHAR_W);
  const wrapped = wrapLines(label, maxChars, MAX_LABEL_LINES);
  const lines = wrapped.length === 0 ? [""] : wrapped;
  const longest = Math.max(...lines.map((line) => line.length));
  const below = measureSub(sub, maxW);
  return {
    w: clamp(Math.max(longest * CHAR_W + 2 * TEXT_PAD_X, below.w), NODE_MIN_W, maxW),
    h: lines.length * LINE_H + below.lines.length * SUB_LINE_H + 2 * TEXT_PAD_Y,
    lines,
    ...(below.lines.length > 0 ? { sub: below.lines } : {}),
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
