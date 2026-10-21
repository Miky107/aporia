import { asString, isFiniteNumber, RenderError, type Props } from "../../props/read.js";
import { listOf } from "../shared/list-source.js";
import { recordsOf } from "../shared/records.js";
import type { RenderCtx } from "../types.js";

export interface Bar {
  readonly label: string;
  readonly value: number;
}

/** O(n) the bars of `props.data` (inline or a `model.data` key): category from `x`, value from `y`. Throws on a non-finite value. */
export function barsOf(props: Props, ctx: RenderCtx): Bar[] {
  const xKey = asString(props["x"], "x");
  const yKey = asString(props["y"], "y");
  return recordsOf(listOf(props, "data", ctx)).map((record) => {
    const value = record[yKey];
    if (!isFiniteNumber(value)) throw new RenderError(`bar ${yKey} must be a finite number`);
    return { label: asString(record[xKey], ""), value };
  });
}

/** O(n) The largest bar (the first of equal ones), when there is any. */
export function largestOf(bars: readonly Bar[]): Bar | undefined {
  return bars.reduce<Bar | undefined>(
    (best, bar) => (best === undefined || bar.value > best.value ? bar : best),
    undefined,
  );
}
