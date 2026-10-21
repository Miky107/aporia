import { SURFACE } from "../shared/tones.js";
import type { Extent } from "./values.js";

/** O(1) Share of the tone in a cell, as a whole percentage in [0, 100]. */
function shareOf(value: number, extent: Extent): number {
  const span = extent.max - extent.min;
  const t = span === 0 ? 1 : (value - extent.min) / span;
  return Math.round(Math.min(Math.max(t, 0), 1) * 100);
}

/**
 * O(1) Fill of one cell: linear from the figure surface at the minimum to the tone at the maximum, so the
 * smallest value reads as the empty end in either theme. A flat matrix takes the full tone.
 */
export function shadeOf(value: number, extent: Extent, tone: string): string {
  return `color-mix(in srgb, ${tone} ${String(shareOf(value, extent))}%, ${SURFACE})`;
}
