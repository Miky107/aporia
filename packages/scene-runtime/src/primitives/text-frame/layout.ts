import { widthOf } from "./advance.js";

/** Fixed-width metric other primitives still size their 12px monospace labels with. */
export const CHAR_W = 7.2;
export const FONT_SIZE = 12;
/** Prose of a text-frame: the UI font at 14px on 22px lines, inside a 12px padding. */
export const TEXT_SIZE = 14;
export const LINE_H = 22;
export const PAD = 12;

/** A run of non-space characters on one line: `[start, end)` in text offsets, at pixel `x` with width `w`. */
export interface Token {
  readonly start: number;
  readonly end: number;
  readonly line: number;
  readonly x: number;
  readonly w: number;
}

/** One drawn line: `[start, end)` from its first to its last drawn character, indented to pixel `x`. */
export interface Row {
  readonly line: number;
  readonly start: number;
  readonly end: number;
  readonly x: number;
  readonly w: number;
}

export interface TextLayout {
  readonly tokens: readonly Token[];
  readonly rows: readonly Row[];
  readonly lines: number;
}

const isBreak = (ch: string | undefined): boolean =>
  ch === " " || ch === "\n" || ch === "\t" || ch === "\r";

/** Wrap state: the line being filled, where its drawn text starts, and the pixel run so far. */
interface Cursor {
  line: number;
  /** Offset of the first drawn character of the line; -1 while the line holds no word yet. */
  start: number;
  /** Indent of the line (leading spaces after a hard break). */
  indent: number;
  /** Width drawn so far, from `start`. */
  x: number;
  /** Width of the spaces since the last word. */
  gap: number;
  end: number;
}

function wordEnd(text: string, from: number): number {
  let end = from;
  while (end < text.length && !isBreak(text[end])) end += 1;
  return end;
}

/** O(1) closes the current line into a row (when it drew anything) and opens the next. */
function newline(cursor: Cursor, rows: Row[]): void {
  if (cursor.start >= 0)
    rows.push({
      line: cursor.line,
      start: cursor.start,
      end: cursor.end,
      x: PAD + cursor.indent,
      w: cursor.x,
    });
  cursor.line += 1;
  cursor.start = -1;
  cursor.x = 0;
  cursor.gap = 0;
  cursor.indent = 0;
}

/** O(len) cuts a word wider than a line at the last character that fits (at least one per line). */
function cutAt(text: string, from: number, end: number, room: number): number {
  let at = from + 1;
  let w = widthOf(text, from, at, TEXT_SIZE);
  while (at < end) {
    const next = w + widthOf(text, at, at + 1, TEXT_SIZE);
    if (next > room) break;
    w = next;
    at += 1;
  }
  return at;
}

function placeWord(
  text: string,
  word: readonly [number, number],
  room: number,
  state: { cursor: Cursor; rows: Row[]; tokens: Token[] },
): void {
  const { cursor, rows, tokens } = state;
  let at = word[0];
  const end = word[1];
  while (at < end) {
    const w = widthOf(text, at, end, TEXT_SIZE);
    const avail = room - cursor.indent;
    if (cursor.start >= 0 && cursor.x + cursor.gap + w > avail) newline(cursor, rows);
    const fits = cursor.start >= 0 || w <= room - cursor.indent;
    const stop = fits ? end : cutAt(text, at, end, Math.max(room - cursor.indent, 1));
    const piece = fits ? w : widthOf(text, at, stop, TEXT_SIZE);
    if (cursor.start < 0) cursor.start = at;
    const x = PAD + cursor.indent + cursor.x + cursor.gap;
    tokens.push({ start: at, end: stop, line: cursor.line, x, w: piece });
    cursor.x += cursor.gap + piece;
    cursor.gap = 0;
    cursor.end = stop;
    at = stop;
    if (at < end) newline(cursor, rows);
  }
}

/**
 * O(n) greedy word wrap of prose into pixel tokens and drawn rows. Spaces inside a line and the indent after a hard
 * break are kept as written; only the spaces at a soft wrap are dropped. Words wider than a line are cut.
 */
export function layoutText(text: string, width: number): TextLayout {
  const room = Math.max(width - 2 * PAD, 1);
  const tokens: Token[] = [];
  const rows: Row[] = [];
  const cursor: Cursor = { line: 0, start: -1, indent: 0, x: 0, gap: 0, end: 0 };
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\n") {
      newline(cursor, rows);
      i += 1;
    } else if (isBreak(ch)) {
      const w = widthOf(text, i, i + 1, TEXT_SIZE);
      if (cursor.start >= 0) cursor.gap += w;
      else if (ch !== "\r") cursor.indent = Math.min(cursor.indent + w, room / 2);
      i += 1;
    } else {
      const end = wordEnd(text, i);
      placeWord(text, [i, end], room, { cursor, rows, tokens });
      i = end;
    }
  }
  newline(cursor, rows);
  return { tokens, rows, lines: cursor.line };
}

/** O(1) top of a line's box. */
export const lineTop = (line: number): number => PAD + line * LINE_H;

/** O(1) whether a line is inside the frame height. */
export const lineVisible = (line: number, height: number): boolean =>
  PAD + (line + 1) * LINE_H <= height;

/** O(rows) height the text needs: padding plus its lines, at least one. */
export const contentHeight = (layout: TextLayout): number =>
  2 * PAD + Math.max(layout.lines, 1) * LINE_H;
