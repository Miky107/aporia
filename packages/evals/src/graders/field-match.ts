import { equalNormalized, gradeEquality } from "./equality";
import type { GradeResult } from "./types";

/** Each expected path must hold the expected value, with forgiving string comparison. */
export function gradeFieldMatch(expected: unknown, actual: unknown): GradeResult {
  return gradeEquality("field-match", expected, actual, equalNormalized);
}
