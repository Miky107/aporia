import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { barsOf } from "./rows.js";

/** O(n) `total`: the sum of the bar values. */
export function deriveBar(props: Props, ctx: RenderCtx): Derived {
  return { total: barsOf(props, ctx).reduce((sum, bar) => sum + bar.value, 0) };
}
