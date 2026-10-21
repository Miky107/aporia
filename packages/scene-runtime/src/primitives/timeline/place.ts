import { PAD } from "../text-frame/layout.js";
import type { TimelineEvent } from "./events.js";

export const LABEL_W = 6.3;
export const ROW_H = 16;
const GAP = 6;

export interface Placed {
  readonly event: TimelineEvent;
  readonly x: number;
  readonly row: number;
  readonly labelX: number;
  /** Text shown (truncated with an ellipsis when the row has no room; empty when nothing fits). */
  readonly text: string;
}

/** Float noise (e.g. 50.4 / 6.3 = 7.999...) must not cost a character that exactly fits. */
const EPS = 1e-6;

const fit = (label: string, room: number): string => {
  if (label.length * LABEL_W <= room + EPS) return label;
  const chars = Math.floor(Math.max(room, 0) / LABEL_W + EPS);
  return chars >= 2 ? `${label.slice(0, chars - 1)}…` : "";
};

function chooseRow(rowEnd: readonly number[], desired: number): number {
  const free = rowEnd.findIndex((end) => end + GAP <= desired);
  if (free >= 0) return free;
  return rowEnd.reduce((best, end, r) => (end < (rowEnd[best] ?? Infinity) ? r : best), 0);
}

/** O(n log n) stagger labels over `rows` rows, in x order, first fit; labels never overlap (they shift right, then truncate). */
export function placeLabels(
  items: readonly { event: TimelineEvent; x: number }[],
  width: number,
  rows: number,
): Placed[] {
  const right = width - PAD;
  const rowEnd = Array.from({ length: Math.max(rows, 1) }, () => Number.NEGATIVE_INFINITY);
  const sorted = items.toSorted((a, b) => a.x - b.x || a.event.id.localeCompare(b.event.id));
  return sorted.map(({ event, x }) => {
    const wanted = event.label.length * LABEL_W;
    const desired = Math.max(Math.min(x - 3, right - wanted), PAD);
    const row = chooseRow(rowEnd, desired);
    const labelX = Math.max(desired, (rowEnd[row] ?? PAD) + GAP);
    const text = fit(event.label, right - labelX);
    if (text !== "") rowEnd[row] = labelX + text.length * LABEL_W;
    return { event, x, row, labelX, text };
  });
}
