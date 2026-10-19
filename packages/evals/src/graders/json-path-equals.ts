import { equalExact, gradeEquality } from "./equality";
import type { GradeResult } from "./types";

/** Each expected path must hold a value strictly deep-equal to the expected one. */
export function gradeJsonPathEquals(expected: unknown, actual: unknown): GradeResult {
  return gradeEquality("json-path-equals", expected, actual, equalExact);
}
