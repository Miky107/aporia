import { checkInvariant } from "./invariant.js";
import { checkPoint } from "./point.js";
import { checkStructural } from "./structural.js";
import type { CheckableModel, CheckOptions, CheckResult, CheckSpec } from "./types.js";

const unrecognised = (index: number): CheckResult => ({
  index, kind: "point", ok: false, message: "check has none of at/expect, invariant or structure",
});

function runOne(index: number, check: CheckSpec, model: CheckableModel, options: CheckOptions): CheckResult {
  if (check.structure !== undefined) return checkStructural(index, check.structure, model.data);
  if (check.invariant !== undefined) return checkInvariant(index, check, model, options);
  if (check.at !== undefined || check.expect !== undefined) return checkPoint(index, check, model, options);
  return unrecognised(index);
}

/**
 * Evaluates every `model.checks` entry (plus `options.structural`) deterministically; never throws.
 * Evaluation is bounded by the expression evaluator's depth, step and (generous) time limits; see `CHECK_LIMITS`.
 */
export function runChecks(model: CheckableModel, options: CheckOptions = {}): CheckResult[] {
  const declared = model.checks.map((check, i) => runOne(i, check, model, options));
  const extra = (options.structural ?? []).map((kind, i) => checkStructural(model.checks.length + i, kind, model.data));
  return [...declared, ...extra];
}
