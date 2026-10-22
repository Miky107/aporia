import type { Box } from "../shared/boxes.js";

export const PAD = 8;
const TITLE_H = 22;
const MIN_FONT = 9;
const MAX_FONT = 13;
/** Line height and glyph advance as fractions of the font size (a monospace face). */
const LINE = 1.5;
const ADVANCE = 0.6;
/** Lines longer than this do not shrink the font further; they are cut with an ellipsis. */
const SIZING_CHARS = 120;

/** Where every visible line of a code block goes. Lines are 0-based indexes of the text here. */
export interface CodeLayout {
  readonly font: number;
  readonly lineH: number;
  readonly charW: number;
  /** Baseline of the title, when there is one. */
  readonly titleY: number;
  /** Top of the first visible row. */
  readonly top: number;
  /** Right edge of the line numbers (they are right-aligned). */
  readonly gutterRight: number;
  readonly codeX: number;
  readonly first: number;
  readonly rows: number;
  /** Characters of code that fit one row. */
  readonly maxChars: number;
  readonly width: number;
}

export interface LayoutInput {
  readonly lines: readonly string[];
  readonly startLine: number;
  /** 1-based line to keep in view (0 for none). */
  readonly focused: number;
  readonly titled: boolean;
  readonly width: number;
  readonly height: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);

/** O(lines) The font that fits the whole text when it can, the rows that fit, and the window that keeps the focus in view. */
export function layoutCode(input: LayoutInput): CodeLayout {
  const { lines, width, height } = input;
  const digits = String(input.startLine + lines.length - 1).length;
  const longest = Math.min(Math.max(...lines.map((l) => l.length), 1), SIZING_CHARS);
  const titleH = input.titled ? TITLE_H : 0;
  const availH = Math.max(height - 2 * PAD - titleH, 0);
  const byHeight = availH / (lines.length * LINE);
  const byWidth = (width - 2 * PAD) / ((longest + digits + 2) * ADVANCE);
  const font = clamp(Math.min(byHeight, byWidth), MIN_FONT, MAX_FONT);
  const lineH = font * LINE;
  const charW = font * ADVANCE;
  const gutterRight = PAD + digits * charW;
  const codeX = gutterRight + 1.5 * charW;
  const rows = clamp(Math.floor(availH / lineH), 0, lines.length);
  const anchor = input.focused > 0 ? input.focused - 1 - Math.floor(rows / 3) : 0;
  const first = clamp(anchor, 0, lines.length - rows);
  const maxChars = Math.max(Math.floor((width - PAD - codeX) / charW), 0);
  return {
    font,
    lineH,
    charW,
    titleY: PAD + 14,
    top: PAD + titleH,
    gutterRight,
    codeX,
    first,
    rows,
    maxChars,
    width,
  };
}

/** O(1) Whether a 0-based line is in the visible window. */
export const isShown = (layout: CodeLayout, line: number): boolean =>
  line >= layout.first && line < layout.first + layout.rows;

/** O(1) Top of the row of a visible 0-based line. */
export const rowTop = (layout: CodeLayout, line: number): number =>
  layout.top + (line - layout.first) * layout.lineH;

/** O(1) The band of a whole visible row, gutter included; undefined when the line is scrolled out. */
export function lineBox(layout: CodeLayout, line: number): Box | undefined {
  if (!isShown(layout, line)) return undefined;
  return { x: PAD / 2, y: rowTop(layout, line), w: layout.width - PAD, h: layout.lineH };
}

/** O(1) The box of columns [from, to) of a visible line, cut to the columns that are painted. */
export function columnsBox(
  layout: CodeLayout,
  line: number,
  from: number,
  to: number,
): Box | undefined {
  if (!isShown(layout, line)) return undefined;
  const a = clamp(from, 0, layout.maxChars);
  const b = clamp(to, a, layout.maxChars);
  const x = layout.codeX + a * layout.charW - 2;
  return {
    x,
    y: rowTop(layout, line) + 1,
    w: Math.max((b - a) * layout.charW + 4, 4),
    h: layout.lineH - 2,
  };
}
