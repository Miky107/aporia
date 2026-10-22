import type { VNode } from "../../vdom/index.js";
import { charsFitting, wrapLines } from "../shared/ellipsis.js";
import {
  BADGE_R,
  CHAR_W,
  calloutGroup,
  inkOf,
  labelLines,
  LINE_H,
  marker,
  MAX_LINES,
  MAX_SUB_LINES,
  SUB_CHAR_W,
  TEXT_GAP,
  type CalloutItem,
  type Placed,
} from "./callouts.js";
import type { Bounds } from "./geometry.js";

/** Room kept above the badges for the leaders to rise into the drawing, and below the last line. */
export const BAND_TOP = 14;
const BAND_PAD = 8;
/** Narrowest slot a callout in the band may take; narrower bands go back to a column. */
export const BAND_MIN_SLOT = 150;

/** O(1) Characters of text (of advance `w`) a slot `slot` pixels wide holds beside its badge. */
const charsIn = (slot: number, w = CHAR_W): number =>
  charsFitting(slot - 2 * BADGE_R - TEXT_GAP - 8, w);

/** O(n) Height of a band under the drawing for callouts with these labels and subs, in slots `slot` wide. */
export function bandNeed(
  items: readonly { readonly label: string; readonly sub: string }[],
  slot: number,
): number {
  if (items.length === 0) return 0;
  const max = charsIn(slot);
  const rows = Math.max(
    ...items.map(
      (it) =>
        wrapLines(it.label, max, MAX_LINES).length +
        wrapLines(it.sub, charsIn(slot, SUB_CHAR_W), MAX_SUB_LINES).length,
    ),
  );
  return BAND_TOP + BADGE_R + rows * LINE_H + BAND_PAD;
}

/** O(1) The badge's x in its slot: under its piece when it can be, else at the slot's start, leaving room for text. */
function badgeX(anchor: number, start: number, slot: number): number {
  const lo = start + BADGE_R + 2;
  return Math.min(Math.max(anchor, lo), start + slot * 0.3);
}

/**
 * O(n log n) Callouts in a band under the drawing, one slot each from left to right in the order of their pieces, so
 * leaders rise to the pieces without crossing; label and sub wrap to the slot.
 */
export function drawBand(items: readonly CalloutItem[], band: Bounds, key: string): VNode[] {
  if (items.length === 0) return [];
  const slot = band.w / items.length;
  const max = charsIn(slot);
  const y = band.y + BAND_TOP + BADGE_R;
  return [...items]
    .sort((a, b) => a.anchor.x - b.anchor.x)
    .map((it, i) => {
      const bx = badgeX(it.anchor.x, band.x + i * slot, slot);
      const placed: Placed = {
        ...it,
        lines: wrapLines(it.text, max, MAX_LINES),
        quiet: wrapLines(it.sub ?? "", charsIn(slot, SUB_CHAR_W), MAX_SUB_LINES),
        y,
      };
      const up = it.free !== true;
      return calloutGroup(placed, key, [
        ...marker(placed, bx, inkOf(it), { up }),
        ...labelLines(placed, bx + TEXT_GAP),
      ]);
    });
}
