import type { Props } from "../../props/read.js";
import type { Derived } from "../types.js";
import { extentOf, matrixOf } from "./values.js";

/** O(cells) `min` and `max`: the smallest and the largest value (0 for an empty matrix). */
export function deriveMatrixHeat(props: Props): Derived {
  const { min, max } = extentOf(matrixOf(props));
  return { min, max };
}
