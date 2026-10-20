import { z } from "zod";
import { OPS, type Bound, type Op } from "./types";

/** A threshold as written in a suite file: a bare number, or an explicit comparison. */
export const BoundSpecSchema = z.union([
  z.number(),
  z.strictObject({
    op: z.enum(OPS),
    value: z.number(),
    tolerance: z.number().min(0).optional(),
  }),
]);

export type BoundSpec = z.infer<typeof BoundSpecSchema>;

/**
 * Bare numbers default to `<=` when the metric name ends in `_max` and to `>=` otherwise.
 * An explicit `within` without a tolerance has tolerance 0.
 */
export function toBound(metric: string, spec: BoundSpec): Bound {
  if (typeof spec === "number") {
    return { op: metric.endsWith("_max") ? "<=" : ">=", value: spec, tolerance: 0 };
  }
  return { op: spec.op, value: spec.value, tolerance: spec.tolerance ?? 0 };
}

const COMPARATORS: Readonly<Record<Op, (actual: number, bound: Bound) => boolean>> = {
  ">=": (actual, bound) => actual >= bound.value - EPSILON,
  "<=": (actual, bound) => actual <= bound.value + EPSILON,
  "==": (actual, bound) => Math.abs(actual - bound.value) <= EPSILON,
  within: (actual, bound) => Math.abs(actual - bound.value) <= bound.tolerance + EPSILON,
};

/** Absorbs floating point noise from rates such as 0.92 = 23/25. */
const EPSILON = 1e-9;

export function satisfies(actual: number, bound: Bound): boolean {
  return COMPARATORS[bound.op](actual, bound);
}

export function describeBound(bound: Bound): string {
  return bound.op === "within" ? `within ${String(bound.value)} +/- ${String(bound.tolerance)}` : `${bound.op} ${String(bound.value)}`;
}
