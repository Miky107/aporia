import type { GradeResult } from "./types";

export interface Check {
  readonly ok: boolean;
  readonly label: string;
}

/** Folds individual checks into one result: passes only when every check passes. */
export function foldChecks(checks: readonly Check[]): GradeResult {
  if (checks.length === 0) {
    return { pass: true, score: 1, details: "no assertions" };
  }
  const passed = checks.filter((check) => check.ok).length;
  const failing = checks.filter((check) => !check.ok).map((check) => check.label);
  if (failing.length === 0) {
    return { pass: true, score: 1, details: `${String(passed)} of ${String(checks.length)} checks passed` };
  }
  return { pass: false, score: passed / checks.length, details: `failed: ${failing.join("; ")}` };
}

/** Returns the expectation as a plain object, or undefined when it is anything else. */
export function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  return value as Record<string, unknown>;
}

/** Result for a grader whose expectation has the wrong shape. */
export function invalidExpectation(grader: string, shape: string): GradeResult {
  return { pass: false, score: 0, details: `${grader} expects ${shape}` };
}
