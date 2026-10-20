import { isDeepStrictEqual } from "node:util";
import { asRecord, foldChecks, invalidExpectation, type Check } from "./checks";
import { readPath } from "./path";
import type { GradeResult } from "./types";

export type Matcher = (actual: unknown, expected: unknown) => boolean;

/** Strings match after trimming, NFC normalization and case folding; other values compare deeply. */
export function equalNormalized(actual: unknown, expected: unknown): boolean {
  if (typeof actual === "string" && typeof expected === "string") {
    return normalizeText(actual) === normalizeText(expected);
  }
  return isDeepStrictEqual(actual, expected);
}

/** Strict deep equality of the value at each path. */
export function equalExact(actual: unknown, expected: unknown): boolean {
  return isDeepStrictEqual(actual, expected);
}

/** Grades an expectation map of `path: value` pairs against the output. */
export function gradeEquality(grader: string, expected: unknown, actual: unknown, matches: Matcher): GradeResult {
  const assertions = asRecord(expected);
  if (assertions === undefined) {
    return invalidExpectation(grader, "an object of path: value pairs");
  }
  const checks = Object.entries(assertions).map(([path, want]): Check => {
    const got = readPath(actual, path);
    return {
      ok: got.found && matches(got.value, want),
      label: `${path} expected ${JSON.stringify(want)}, got ${got.found ? JSON.stringify(got.value) : "nothing"}`,
    };
  });
  return foldChecks(checks);
}

export function normalizeText(text: string): string {
  return text.trim().normalize("NFC").toLowerCase();
}
