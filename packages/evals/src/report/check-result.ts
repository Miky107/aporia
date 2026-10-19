import type { CheckResult } from "./types";

/** Builds a CheckResult from a list of error messages: no errors means pass. */
export function checkFromErrors(id: string, errors: readonly string[]): CheckResult {
  const pass = errors.length === 0;
  return { id, pass, score: pass ? 1 : 0, details: pass ? "ok" : errors.join("; ") };
}
