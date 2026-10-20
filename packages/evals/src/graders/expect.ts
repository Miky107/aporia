import { foldChecks, invalidExpectation, type Check } from "./checks";
import { asRecord } from "./checks";
import { isOperatorObject, operatorChecks } from "./compare";
import { equalNormalized } from "./equality";
import { readPath } from "./path";
import type { GradeResult } from "./types";

/**
 * Generic `expect` grader: every entry is `path: value` (normalized equality, missing reads as null)
 * or `path: { operator: argument, ... }` (lt, lte, gt, gte, eq, in, notIn, absent, matches, contains, notContains;
 * `min` and `max` are deprecated aliases of `gte` and `lte`).
 */
export function gradeExpect(expected: unknown, actual: unknown): GradeResult {
  const assertions = asRecord(expected);
  if (assertions === undefined) {
    return invalidExpectation("expect", "an object of path: value-or-operators pairs");
  }
  return foldChecks(Object.entries(assertions).flatMap(([path, spec]) => checksFor(path, spec, actual)));
}

function checksFor(path: string, spec: unknown, actual: unknown): Check[] {
  const read = readPath(actual, path);
  if (isOperatorObject(spec)) {
    return operatorChecks(path, spec, read);
  }
  const ok = read.found ? equalNormalized(read.value, spec) : spec === null;
  return [{ ok, label: `${path} expected ${JSON.stringify(spec)}, got ${read.found ? JSON.stringify(read.value) : "nothing"}` }];
}
