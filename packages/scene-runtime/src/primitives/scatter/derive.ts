import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { dotsOf, slopeOf } from "./rows.js";
import { keeperOf } from "./where.js";

/**
 * O(n) `count` of the well-formed points `where` keeps, `total` of all of them, and the least-squares `slope` over the
 * kept ones when their x values spread (omitted otherwise).
 */
export function deriveScatter(props: Props, ctx: RenderCtx): Derived {
  const dots = dotsOf(props, ctx);
  const kept = dots.filter(keeperOf(props, ctx));
  const slope = slopeOf(kept.map((d) => [d.x, d.y] as const));
  const counts = { count: kept.length, total: dots.length };
  return slope === undefined ? counts : { ...counts, slope };
}
