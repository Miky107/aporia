import { isFiniteNumber, isRecord, type Props } from "../../props/read.js";
import { resolveValue } from "../shared/value.js";
import type { RenderCtx } from "../types.js";
import type { Dot } from "./rows.js";

/** Opacity of a point `where` leaves out: still there, so the reader sees what the filter hides. */
export const FADED = 0.15;

/** O(|expr|) A bound of `where`; absent or unresolvable means unbounded on that side. */
function bound(value: unknown, ctx: RenderCtx, fallback: number): number {
  if (value === undefined) return fallback;
  try {
    const resolved = resolveValue(value, ctx);
    return Number.isFinite(resolved) ? resolved : fallback;
  } catch {
    return fallback;
  }
}

/** O(1) A test telling the points `where` keeps: those whose row `key` lies in [min, max]; rows without the key stay. */
export function keeperOf(props: Props, ctx: RenderCtx): (dot: Dot) => boolean {
  const where = props["where"];
  if (!isRecord(where) || typeof where["key"] !== "string") return () => true;
  const key = where["key"];
  const min = bound(where["min"], ctx, -Infinity);
  const max = bound(where["max"], ctx, Infinity);
  return (dot) => {
    const value = dot.row[key];
    return !isFiniteNumber(value) || (value >= min && value <= max);
  };
}
