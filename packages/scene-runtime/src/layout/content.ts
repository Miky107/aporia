/** Height a region's content needs at a width, in px; undefined when the content fills whatever it is given. */
export type Natural = (region: string, width: number) => number | undefined;

/** Narrowest slice a row may give a region before the regions stack instead (phones). */
export const NARROW_SLICE = 220;

/** A slice of the arrangement: its regions and the width each of them gets across. */
export interface Measured {
  readonly ids: readonly string[];
  readonly widths: readonly number[];
}

/**
 * O(regions) Weights for stacked slices from what their content needs: text and tables get their own height, and what
 * remains is shared by the slices that fill any height (plots, maps), at least `min` each. Undefined when no slice has
 * a measure, so the equal split stays.
 */
export function contentWeights(
  slots: readonly Measured[],
  natural: Natural,
  free: number,
  min: number,
): number[] | undefined {
  const needs = slots.map((s) => {
    const all = s.ids.map((id, k) => natural(id, s.widths[k] ?? 0));
    return all.some((n) => n === undefined) ? undefined : Math.max(...(all as number[]), 0);
  });
  const known = needs.filter((n): n is number => n !== undefined);
  if (known.length === 0) return undefined;
  const open = needs.length - known.length;
  const rest = Math.max(free - known.reduce((a, b) => a + b, 0), min * open);
  return needs.map((n) => Math.max(n ?? rest / open, 1));
}
