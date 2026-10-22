import type { Sample } from "../../model/index.js";
import { isFiniteNumber } from "../../props/read.js";

/** O(points) The drawn prediction in model coordinates: the finite [x, y] pairs of `polyline`, others dropped. */
export function polylineOf(value: unknown): Sample[] {
  if (!Array.isArray(value)) return [];
  return (value as unknown[]).flatMap((p) =>
    Array.isArray(p) && isFiniteNumber(p[0]) && isFiniteNumber(p[1]) ? [{ x: p[0], y: p[1] }] : [],
  );
}
