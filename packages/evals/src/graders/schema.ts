import { schemaErrors } from "../validation/json-schema";
import { invalidExpectation } from "./checks";
import type { GradeResult } from "./types";

/**
 * The expectation is a JSON Schema (2020-12); the output must validate against it.
 * Contract schemas are authored in YAML and may carry stray annotation keys (see contract findings),
 * so unknown keywords are ignored here instead of failing the whole check.
 */
export function gradeSchema(expected: unknown, actual: unknown): GradeResult {
  if (typeof expected !== "object" || expected === null || Array.isArray(expected)) {
    return invalidExpectation("schema", "a JSON Schema object");
  }
  const errors = schemaErrors(expected, actual, "lenient");
  if (errors.length === 0) {
    return { pass: true, score: 1, details: "output matches schema" };
  }
  return { pass: false, score: 0, details: errors.join("; ") };
}
