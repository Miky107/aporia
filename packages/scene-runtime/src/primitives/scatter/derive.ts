import type { Props } from "../../props/read.js";
import type { Derived } from "../types.js";
import { pairsOf, slopeOf } from "./rows.js";

/** O(n) `count` of the well-formed points, and the least-squares `slope` when the x values spread (omitted otherwise). */
export function deriveScatter(props: Props): Derived {
  const pairs = pairsOf(props);
  const slope = slopeOf(pairs);
  return slope === undefined ? { count: pairs.length } : { count: pairs.length, slope };
}
