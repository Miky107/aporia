/** Fixed-width font metric shared by text-frame and annotated-text (12px monospace). */
export const CHAR_W = 7.2;
export const LINE_H = 20;
export const PAD = 12;
export const FONT_SIZE = 12;

/** A run of non-space characters on one line: `[start, end)` in text offsets. */
export interface Token {
  readonly start: number;
  readonly end: number;
  readonly line: number;
  readonly col: number;
}

export interface TextLayout {
  readonly tokens: readonly Token[];
  readonly lines: number;
  readonly cols: number;
}

interface Cursor {
  line: number;
  col: number;
}

const isBreak = (ch: string | undefined): boolean => ch === " " || ch === "\n" || ch === "\t" || ch === "\r";

/** Columns that fit a frame of this pixel width (at least one). */
export const columnsFor = (width: number): number => Math.max(Math.floor((width - 2 * PAD) / CHAR_W), 1);

function wordEnd(text: string, from: number): number {
  let end = from;
  while (end < text.length && !isBreak(text[end])) end += 1;
  return end;
}

function placeWord(word: readonly [number, number], cols: number, cursor: Cursor, out: Token[]): void {
  const [start, end] = word;
  if (cursor.col > 0 && cursor.col + (end - start) > cols) {
    cursor.line += 1;
    cursor.col = 0;
  }
  let at = start;
  while (end - at > cols) {
    out.push({ start: at, end: at + cols, line: cursor.line, col: 0 });
    at += cols;
    cursor.line += 1;
  }
  out.push({ start: at, end, line: cursor.line, col: cursor.col });
  cursor.col += end - at;
}

/** O(n) greedy word wrap into tokens with line/column cells; long words are cut at the column count. */
export function layoutText(text: string, width: number): TextLayout {
  const cols = columnsFor(width);
  const tokens: Token[] = [];
  const cursor: Cursor = { line: 0, col: 0 };
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\n") {
      cursor.line += 1;
      cursor.col = 0;
      i += 1;
    } else if (isBreak(ch)) {
      cursor.col = cursor.col > 0 ? cursor.col + 1 : 0;
      i += 1;
    } else {
      const end = wordEnd(text, i);
      placeWord([i, end], cols, cursor, tokens);
      i = end;
    }
  }
  return { tokens, lines: cursor.line + 1, cols };
}

/** Pixel box of a token, clamped to the frame. */
export function tokenBox(token: Token, width: number, height: number): { x: number; y: number; w: number; h: number } {
  const x = Math.min(PAD + token.col * CHAR_W, width);
  const y = Math.min(PAD + token.line * LINE_H, height);
  return { x, y, w: Math.max(Math.min((token.end - token.start) * CHAR_W, width - x), 0), h: LINE_H };
}

/** O(1) whether a line is inside the frame height. */
export const lineVisible = (line: number, height: number): boolean => PAD + (line + 1) * LINE_H <= height;
