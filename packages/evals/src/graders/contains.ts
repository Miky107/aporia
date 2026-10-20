import { z } from "zod";
import { asRecord, foldChecks, invalidExpectation, type Check } from "./checks";
import { readPath } from "./path";
import type { GradeResult } from "./types";

/** Reserved `expect` key holding map path -> needles for the `contains` grader. */
export const CONTAINS_KEY = "contains";

const NeedlesSchema = z.array(z.string().min(1)).min(1);

/** Each expected path must hold a string containing every needle (case-insensitive). */
export function gradeContains(expected: unknown, actual: unknown): GradeResult {
  const assertions = asRecord(expected);
  if (assertions === undefined) {
    return invalidExpectation("contains", "an object of path: [needles] pairs");
  }
  return foldChecks(Object.entries(assertions).flatMap(([path, needles]) => checkNeedles(path, needles, actual)));
}

function checkNeedles(path: string, needles: unknown, actual: unknown): Check[] {
  const parsed = NeedlesSchema.safeParse(needles);
  if (!parsed.success) {
    return [{ ok: false, label: `${path} needs a non-empty list of strings` }];
  }
  const got = readPath(actual, path);
  const haystack = typeof got.value === "string" ? got.value.toLowerCase() : "";
  return parsed.data.map((needle) => ({
    ok: got.found && haystack.includes(needle.toLowerCase()),
    label: `${path} does not contain ${JSON.stringify(needle)}`,
  }));
}
