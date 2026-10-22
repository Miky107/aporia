import { asString, RenderError, type Props } from "../../props/read.js";
import { listOf } from "../shared/list-source.js";
import { recordsOf } from "../shared/records.js";
import { rowToneOf } from "../shared/row-tone.js";
import type { Tone } from "../shared/tones.js";
import { resolveValue } from "../shared/value.js";
import type { RenderCtx } from "../types.js";

export interface Bar {
  readonly label: string;
  readonly value: number;
  /** The row's own tone, when it sets one; otherwise the primitive's. */
  readonly tone?: Tone;
}

const BAR_TONES: readonly Tone[] = ["ink", "accent", "tension", "muted"];

/** O(|expr|) A row value: a number, an expression over `$params` or a derived ref. Throws when it does not resolve to a finite number. */
function rowValue(value: unknown, yKey: string, ctx: RenderCtx): number {
  let resolved = Number.NaN;
  try {
    resolved = resolveValue(value, ctx);
  } catch (error) {
    const why = error instanceof Error ? `: ${error.message}` : "";
    throw new RenderError(`bar ${yKey} must be a finite number${why}`);
  }
  if (!Number.isFinite(resolved)) throw new RenderError(`bar ${yKey} must be a finite number`);
  return resolved;
}

/** O(n) the rows of `props.data` (inline or a `model.data` key), objects only. */
export const rowsOf = (props: Props, ctx: RenderCtx): Props[] =>
  recordsOf(listOf(props, "data", ctx));

/** O(n) the bars of `props.data`: category from `x`, value from `y` (number, expression or derived ref), optional row `tone` or `toneWhen`. */
export function barsOf(props: Props, ctx: RenderCtx): Bar[] {
  const xKey = asString(props["x"], "x");
  const yKey = asString(props["y"], "y");
  return rowsOf(props, ctx).map((record) => {
    const value = rowValue(record[yKey], yKey, ctx);
    const tone = rowToneOf(record, BAR_TONES, ctx);
    const label = asString(record[xKey], "");
    return tone === undefined ? { label, value } : { label, value, tone };
  });
}

/** O(n) The largest bar (the first of equal ones), when there is any. */
export function largestOf(bars: readonly Bar[]): Bar | undefined {
  return bars.reduce<Bar | undefined>(
    (best, bar) => (best === undefined || bar.value > best.value ? bar : best),
    undefined,
  );
}
