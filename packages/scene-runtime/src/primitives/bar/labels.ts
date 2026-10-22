import type { Frame } from "../../frame/index.js";
import { formatNumber } from "../../format/number.js";
import type { Locale } from "../../i18n/locale.js";
import type { VNode } from "../../vdom/index.js";
import { charsFitting, ellipsize } from "../shared/ellipsis.js";
import { monoText } from "../shared/text.js";
import { drawable, type BarGeometry } from "./geometry.js";
import type { Bar } from "./rows.js";

/** Advance of the 10.5px monospace labels. */
export const CHAR_W = 6.3;
const LABEL_GAP = 6;
/** Category names sit under the plot, on the row the numeric ticks would use. */
const LABEL_DY = 16;
/** A name longer than this is cut before thinning, so one long name cannot hide all the others. */
const MAX_CHARS = 16;
/** Horizontal slots at least this tall carry their name above the bar, inside the plot. */
const ROOM_ABOVE = 40;
const VALUE_GAP = 4;

/** O(n) Every `step`-th index, always the first and the last; the one before the last drops when they would touch. */
export function keptIndices(count: number, step: number): number[] {
  const kept = Array.from({ length: count }, (_, i) => i).filter((i) => i % step === 0);
  const last = count - 1;
  if (last < 0 || kept.at(-1) === last) return kept;
  if (last - (kept.at(-1) ?? 0) < step) kept.pop();
  return [...kept, last];
}

/** O(n) How many slots one name needs so that neighbouring names never touch. */
export function thinningStep(labels: readonly string[], slot: number): number {
  const longest = Math.max(0, ...labels.map((l) => Math.min(l.length, MAX_CHARS)));
  const need = longest * CHAR_W + LABEL_GAP;
  return Math.max(1, Math.ceil(need / Math.max(slot, 1)));
}

/** O(n) Category names under vertical bars, thinned to every k-th (first and last kept) when they would collide. */
function verticalNames(bars: readonly Bar[], geometry: BarGeometry, frame: Frame): VNode[] {
  const labels = bars.map((b) => b.label);
  const step = thinningStep(labels, geometry.slot);
  const room = charsFitting(step * geometry.slot - LABEL_GAP, CHAR_W);
  return keptIndices(bars.length, step).flatMap((i) => {
    const text = ellipsize(labels[i] ?? "", Math.min(room, MAX_CHARS));
    const at = { x: geometry.center(i), y: frame.plot.bottom + LABEL_DY, "text-anchor": "middle" };
    return text === "" ? [] : [monoText(at, text)];
  });
}

/** O(n) Category names of horizontal bars: above each bar when the slot has room, else in the left margin. */
function horizontalNames(bars: readonly Bar[], geometry: BarGeometry, frame: Frame): VNode[] {
  const above = geometry.slot >= ROOM_ABOVE;
  const room = above
    ? (frame.plot.right - frame.plot.left) / CHAR_W
    : charsFitting(frame.plot.left - 8, CHAR_W);
  return bars.flatMap((bar, i) => {
    const text = ellipsize(bar.label, room);
    const y = above ? geometry.center(i) - geometry.thickness / 2 - 4 : geometry.center(i) + 3.5;
    const at = above
      ? { x: frame.plot.left + 2, y, "text-anchor": "start" }
      : { x: frame.plot.left - 8, y, "text-anchor": "end" };
    return text === "" ? [] : [monoText(at, text)];
  });
}

/** O(n) The category names, placed by orientation. Not clipped: they sit where the clip would cut them. */
export const namesOf = (bars: readonly Bar[], geometry: BarGeometry, frame: Frame): VNode[] =>
  geometry.orient === "vertical"
    ? verticalNames(bars, geometry, frame)
    : horizontalNames(bars, geometry, frame);

/** O(1) A value as printed at its bar: signed when the bars cross zero, with a short axis unit. */
export function valueText(
  value: number,
  signed: boolean,
  unit: string | undefined,
  locale: Locale,
): string {
  const sign = signed && value > 0 ? "+" : "";
  const suffix = unit !== undefined && unit.length <= 4 ? ` ${unit}` : "";
  return `${sign}${formatNumber(value, locale)}${suffix}`;
}

/** O(1) Where a value label goes: past the end of the bar, on the side it grows towards. */
function valueAt(
  geometry: BarGeometry,
  index: number,
  value: number,
): Record<string, number | string> {
  const end = geometry.scale(value);
  if (geometry.orient === "horizontal") {
    const right = end >= geometry.baseline;
    const x = right ? end + VALUE_GAP : end - VALUE_GAP;
    return { x, y: geometry.center(index) + 3.5, "text-anchor": right ? "start" : "end" };
  }
  const up = end <= geometry.baseline;
  const y = up ? end - VALUE_GAP : end + 8 + VALUE_GAP;
  return { x: geometry.center(index), y, "text-anchor": "middle" };
}

/** O(n) Value labels at the end of each drawable bar. */
export function valuesOf(bars: readonly Bar[], geometry: BarGeometry, locale: Locale): VNode[] {
  const signed = bars.some((b) => b.value < 0) && bars.some((b) => b.value > 0);
  return bars.flatMap((bar, i) =>
    drawable(geometry.axis, bar.value)
      ? [
          monoText(
            valueAt(geometry, i, bar.value),
            valueText(bar.value, signed, geometry.axis.unit, locale),
          ),
        ]
      : [],
  );
}
