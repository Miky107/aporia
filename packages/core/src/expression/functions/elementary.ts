import {
  anyToNumber, angleToNumber, clampRule, dimensionless, lerpRule, numberToAngle, powRule, sameDim, sameToAngle, sqrtRule,
} from "./dim-rules.js";
import { scalar, type FunctionTable } from "./types.js";

/** Elementary functions. Non-finite results (ln 0, asin 2...) are reported as `domain` by the evaluator. */
export const ELEMENTARY: FunctionTable = {
  sin: scalar(1, Math.sin, angleToNumber),
  cos: scalar(1, Math.cos, angleToNumber),
  tan: scalar(1, Math.tan, angleToNumber),
  asin: scalar(1, Math.asin, numberToAngle),
  acos: scalar(1, Math.acos, numberToAngle),
  atan: scalar(1, Math.atan, numberToAngle),
  atan2: scalar(2, Math.atan2, sameToAngle),
  exp: scalar(1, Math.exp, dimensionless),
  ln: scalar(1, Math.log, dimensionless),
  log10: scalar(1, Math.log10, dimensionless),
  sqrt: scalar(1, Math.sqrt, sqrtRule),
  abs: scalar(1, Math.abs, sameDim),
  floor: scalar(1, Math.floor, sameDim),
  ceil: scalar(1, Math.ceil, sameDim),
  round: scalar(1, Math.round, sameDim),
  sign: scalar(1, Math.sign, anyToNumber),
  min: scalar(2, Math.min, sameDim),
  max: scalar(2, Math.max, sameDim),
  clamp: scalar(3, (x, lo, hi) => Math.min(Math.max(x, lo), hi), clampRule),
  lerp: scalar(3, (a, b, t) => a + (b - a) * t, lerpRule),
  pow: scalar(2, Math.pow, powRule),
};
