import { z } from "zod";
import { asRecord, foldChecks, invalidExpectation, type Check } from "./checks";
import { readPath } from "./path";
import type { GradeResult } from "./types";

/** `{ min?, max? }` with at least one bound. */
export const BoundsSchema = z
  .strictObject({ min: z.number().optional(), max: z.number().optional() })
  .refine((bounds) => bounds.min !== undefined || bounds.max !== undefined, "range needs min or max");

/** Each expected path must hold a number within its bounds. */
export function gradeRange(expected: unknown, actual: unknown): GradeResult {
  const assertions = asRecord(expected);
  if (assertions === undefined) {
    return invalidExpectation("range", "an object of path: { min, max } pairs");
  }
  return foldChecks(Object.entries(assertions).map(([path, spec]) => checkBounds(path, spec, actual)));
}

function checkBounds(path: string, spec: unknown, actual: unknown): Check {
  const parsed = BoundsSchema.safeParse(spec);
  if (!parsed.success) {
    return { ok: false, label: `${path} has an invalid range ${JSON.stringify(spec)}` };
  }
  const got = readPath(actual, path);
  const value = got.value;
  const ok = got.found && typeof value === "number" && withinBounds(value, parsed.data);
  return { ok, label: `${path} outside ${JSON.stringify(spec)}, got ${JSON.stringify(value)}` };
}

function withinBounds(value: number, bounds: { min?: number | undefined; max?: number | undefined }): boolean {
  return (bounds.min === undefined || value >= bounds.min) && (bounds.max === undefined || value <= bounds.max);
}
