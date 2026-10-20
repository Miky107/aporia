import { z } from "zod";
import { asRecord, foldChecks, invalidExpectation, type Check } from "./checks";
import { operatorChecks } from "./compare";
import { readPath } from "./path";
import type { GradeResult } from "./types";

/**
 * Numeric bounds with at least one bound: `lt`, `lte`, `gt`, `gte`.
 * `min` and `max` are deprecated inclusive aliases of `gte` and `lte`.
 */
export const BoundsSchema = z
  .strictObject({
    lt: z.number().optional(),
    lte: z.number().optional(),
    gt: z.number().optional(),
    gte: z.number().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
  })
  .refine((bounds) => Object.values(bounds).some((bound) => bound !== undefined), "range needs at least one bound");

/** Each expected path must hold a number within its bounds. */
export function gradeRange(expected: unknown, actual: unknown): GradeResult {
  const assertions = asRecord(expected);
  if (assertions === undefined) {
    return invalidExpectation("range", "an object of path: { lt, lte, gt, gte } pairs");
  }
  return foldChecks(Object.entries(assertions).flatMap(([path, spec]) => checkBounds(path, spec, actual)));
}

function checkBounds(path: string, spec: unknown, actual: unknown): Check[] {
  const parsed = BoundsSchema.safeParse(spec);
  if (!parsed.success) {
    return [{ ok: false, label: `${path} has an invalid range ${JSON.stringify(spec)}` }];
  }
  return operatorChecks(path, parsed.data, readPath(actual, path));
}
