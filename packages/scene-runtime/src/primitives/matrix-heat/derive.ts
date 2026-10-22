import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { extentOf, matrixOf } from "./values.js";

/** O(cells) `min` and `max`: the smallest and the largest value (0 for an empty matrix). */
export function deriveMatrixHeat(props: Props, ctx: RenderCtx): Derived {
  const { min, max } = extentOf(matrixOf(props, ctx));
  return { min, max };
}
