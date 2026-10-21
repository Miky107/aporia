import type { Box } from "../shared/boxes.js";
import { charsFitting, wrapLines } from "../shared/ellipsis.js";
import type { Layering } from "../shared/layered.js";

const MAX_W = 170;
const GAP = 10;
const MIN_W = 6;
/** Height of a box that holds only one line: role and text share it. */
const COMPACT_H = 22;
/** Room a full box keeps above and below its text lines. */
const FRAME = 20;
export const TEXT_LINE = 14;
/** Baseline of the first text line, below the role line. */
export const TEXT_TOP = 27;
export const MAX_LINES = 3;
export const CHAR = 6.1;
/** A box at least this tall shows the role line over its text lines. */
export const FULL_MIN_H = FRAME + TEXT_LINE;

const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(Math.max(v, lo), Math.max(lo, hi));

/** O(1) Text lines a box of this height holds (zero when it is compact). */
export const linesIn = (h: number): number =>
  Math.min(MAX_LINES, Math.max(Math.floor((h - FRAME) / TEXT_LINE), 0));

/** O(1) Characters that fit the inset text of a box this wide. */
export const innerChars = (w: number): number => charsFitting(w - 12, CHAR);

/** O(n) Wrapped body lines of a full box; words never cut mid-word, the last line ends in an ellipsis when cut. */
export const bodyLines = (text: string, w: number, h: number): string[] =>
  wrapLines(text, innerChars(w), linesIn(h)).filter((line) => line !== "");

const slotOf = (row: readonly string[], width: number): number => width / Math.max(row.length, 1);
const boxWidth = (slot: number): number => Math.max(Math.min(MAX_W, slot - GAP), MIN_W);

/** O(V) The one height of every box: as tall as the longest wrapped text needs, never taller than a row allows. */
function heightOf(
  entries: readonly { readonly text: string; readonly w: number }[],
  rowH: number,
  height: number,
): number {
  const room = Math.max(Math.min(Math.max(rowH - GAP, COMPACT_H), height), MIN_W);
  const need = Math.max(
    1,
    ...entries.map((e) => wrapLines(e.text, innerChars(e.w), MAX_LINES).length),
  );
  return Math.min(FRAME + TEXT_LINE * need, room);
}

/**
 * O(V) Boxes of the map: one row per layer, the nodes of a row sharing its width. Box width comes from the slot and the
 * height from the text, so a label is never cut to fit a box that is too short for it; everything stays inside the region.
 */
export function placeMap(
  layering: Layering,
  width: number,
  height: number,
  texts: ReadonlyMap<string, string>,
): Map<string, Box> {
  const rows = layering.layers;
  const rowH = height / Math.max(rows.length, 1);
  const widths = new Map<string, number>();
  for (const row of rows) for (const id of row) widths.set(id, boxWidth(slotOf(row, width)));
  const h = heightOf(
    rows.flat().map((id) => ({ text: texts.get(id) ?? "", w: widths.get(id) ?? MIN_W })),
    rowH,
    height,
  );
  const boxes = new Map<string, Box>();
  rows.forEach((row, r) => {
    const slot = slotOf(row, width);
    row.forEach((id, i) => {
      const w = widths.get(id) ?? MIN_W;
      const x = clamp(slot * i + (slot - w) / 2, 0, width - w);
      const y = clamp(r * rowH + (rowH - h) / 2, 0, height - h);
      boxes.set(id, { x, y, w, h });
    });
  });
  return boxes;
}
