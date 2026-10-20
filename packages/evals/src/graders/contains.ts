import { z } from "zod";
import { asRecord, foldChecks, invalidExpectation, type Check } from "./checks";
import { readPath, type PathRead } from "./path";
import type { GradeResult } from "./types";

/** Reserved `expect` key holding map path -> needles for the `contains` grader. */
export const CONTAINS_KEY = "contains";

/** Longest value quoted back in a failure label, so reports stay readable. */
const FOUND_PREVIEW_LIMIT = 120;

const NeedlesSchema = z.array(z.string().min(1)).min(1);

/**
 * Each expected path must hold text containing every needle (case-insensitive). A string is one haystack;
 * an array is one haystack per string element (non-string elements are ignored), and a needle passes when
 * any element contains it.
 */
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
  const haystacks = haystacksOf(got);
  const found = describeFound(got);
  return parsed.data.map((needle) => {
    const key = needle.toLowerCase();
    return {
      ok: haystacks.some((haystack) => haystack.includes(key)),
      label: `${path} does not contain ${JSON.stringify(needle)} (found ${found})`,
    };
  });
}

/** Lower-cased strings to search: the value itself when it is a string, else its string elements. */
function haystacksOf(got: PathRead): string[] {
  if (!got.found) return [];
  if (typeof got.value === "string") return [got.value.toLowerCase()];
  if (!Array.isArray(got.value)) return [];
  return (got.value as unknown[]).filter((item): item is string => typeof item === "string").map((item) => item.toLowerCase());
}

/** Short, JSON-quoted rendering of what the path held, for the failure label. */
function describeFound(got: PathRead): string {
  if (!got.found) return "nothing";
  if (got.value === undefined) return "undefined";
  const rendered = JSON.stringify(got.value);
  return rendered.length > FOUND_PREVIEW_LIMIT ? `${rendered.slice(0, FOUND_PREVIEW_LIMIT)}...` : rendered;
}
