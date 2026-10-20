import { z } from "zod";
import { readPath } from "../path";
import type { GradeContext, GradeResult } from "../types";
import { computeTruth, type Truth } from "./truth";

const NumberMap = z.record(z.string(), z.number());
const OracleSchema = z.object({
  probe: z.object({
    expr: z.string().min(1),
    from: NumberMap,
    to: NumberMap,
    kind: z.enum(["direction", "value"]),
    path: z.string().min(1).default("truth"),
  }),
  tolerance: z.number().min(0).default(1e-6),
});

function matches(truth: Truth, got: unknown, tolerance: number): boolean {
  return typeof truth === "number" ? typeof got === "number" && Math.abs(got - truth) <= tolerance : got === truth;
}

/**
 * The output value at `oracle.probe.path` (default `truth`) must equal the truth computed by code.
 * Oracle: `probe: {expr, from: {var: n}, to: {var: n}, kind: "direction" | "value", path?}`, `tolerance` (default 1e-6, values only).
 */
export function gradeProbeTruth(_expected: unknown, actual: unknown, context?: GradeContext): GradeResult {
  const oracle = OracleSchema.safeParse(context?.oracle);
  if (!oracle.success) return { pass: false, score: 0, details: "probe-truth expects oracle.probe {expr, from, to, kind}", ruleIds: ["probe.oracle"] };
  const { probe, tolerance } = oracle.data;
  const computed = computeTruth(probe);
  if (!computed.ok) return { pass: false, score: 0, details: `probe-truth: ${computed.reason}`, ruleIds: ["probe.eval"] };
  const got = readPath(actual, probe.path);
  if (got.found && matches(computed.truth, got.value, tolerance)) {
    return { pass: true, score: 1, details: `${probe.path} equals computed truth ${String(computed.truth)}` };
  }
  const seen = got.found ? JSON.stringify(got.value) : "missing";
  return { pass: false, score: 0, details: `${probe.path} is ${seen}, computed truth is ${String(computed.truth)}`, ruleIds: ["probe.mismatch"] };
}
