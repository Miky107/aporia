import { asRecord, foldChecks, invalidExpectation, type Check } from "./checks";
import { operatorChecks } from "./compare";
import { readPath } from "./path";
import type { GradeResult } from "./types";

/** Each expected path must be missing, undefined or null in the output. The expectation is `path: { absent: true }`. */
export function gradeAbsent(expected: unknown, actual: unknown): GradeResult {
  const assertions = asRecord(expected);
  if (assertions === undefined) {
    return invalidExpectation("absent", "an object of path: { absent: true } pairs");
  }
  const checks = Object.keys(assertions).flatMap((path): Check[] =>
    operatorChecks(path, { absent: true }, readPath(actual, path)),
  );
  return foldChecks(checks);
}
