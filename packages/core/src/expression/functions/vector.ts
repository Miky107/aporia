import { sameDim, sameToAngle, productRule } from "./dim-rules.js";
import { scalar, type FunctionTable } from "./types.js";

/**
 * The grammar has no vector literal, so these operate on scalars (1-D):
 * dot(a, b) = a*b, norm(a) = |a|, angle(x, y) = atan2(y, x), the polar angle of (x, y).
 */
export const VECTOR: FunctionTable = {
  dot: scalar(2, (a, b) => a * b, productRule),
  norm: scalar(1, Math.abs, sameDim),
  angle: scalar(2, (x, y) => Math.atan2(y, x), sameToAngle),
};
