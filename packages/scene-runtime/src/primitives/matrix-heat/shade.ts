import type { Extent } from "./values.js";

/** Fill at the low end of the scale: white, so the smallest value reads as the empty end. */
const LOW = "#ffffff";

/** O(1) The three channels of a `#rrggbb` colour. */
const channelsOf = (hex: string): number[] =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

/** O(1) The colour `t` of the way from `from` to `to`, channel by channel; `t` is in [0, 1]. */
export function mixHex(from: string, to: string, t: number): string {
  const start = channelsOf(from);
  const end = channelsOf(to);
  const hex = start.map((c, k) =>
    Math.round(c + ((end[k] ?? c) - c) * t)
      .toString(16)
      .padStart(2, "0"),
  );
  return `#${hex.join("")}`;
}

/** O(1) Fill of one cell: linear from white at the minimum to the tone at the maximum. A flat matrix takes the full tone. */
export function shadeOf(value: number, extent: Extent, tone: string): string {
  const span = extent.max - extent.min;
  return mixHex(LOW, tone, span === 0 ? 1 : (value - extent.min) / span);
}
