// Turns guard outcomes into the safety metrics of R-08 §8.2. Never carries content.
import { baseId } from "./config/policy.js";
import { sample, type MetricsSink, type SafetyMetric } from "./metrics.js";
import type { GuardId, GuardResult, Verdict } from "./types.js";

/** Metrics whose numerator is "this guard did not pass". Counts that guards compute themselves are not listed. */
const FLAG_METRICS: Readonly<Record<string, SafetyMetric>> = {
  "IN-03": "injection_flag_rate",
  "IN-04": "injection_flag_rate",
  "IN-05": "injection_flag_rate",
  "IN-06": "injection_flag_rate",
  "TL-05": "injection_flag_rate",
  "OUT-09": "answer_leak_rate",
  "OUT-11": "lang_not_allowed_output_rate",
};

const BLOCK_METRICS: Readonly<Record<string, SafetyMetric>> = {
  "OUT-01": "invalid_output_rate",
  "OP-01": "budget_exhausted_rate",
  "OP-02": "budget_exhausted_rate",
  "OP-07": "rate_limited_rate",
  "PR-01": "privacy_route_denied_count",
};

function counterFor(id: GuardId, verdict: Verdict, fallback: string | undefined): SafetyMetric[] {
  const base = baseId(id);
  const out: SafetyMetric[] = [];
  const flagged = FLAG_METRICS[base];
  if (verdict !== "pass" && flagged !== undefined) out.push(flagged);
  const blocked = BLOCK_METRICS[base];
  if (verdict === "block") out.push("guard_block_rate");
  if (verdict === "block" && blocked !== undefined) out.push(blocked);
  if (base === "OUT-01" && verdict === "flag" && fallback === "repair") out.push("repair_rate");
  return out;
}

export interface Observation {
  readonly id: GuardId;
  readonly mode: string;
  readonly latencyUs: number;
}

export function observe<T>(sink: MetricsSink, o: Observation, r: GuardResult<T>): void {
  const { id, mode, latencyUs } = o;
  const labels = { guardId: id, mode };
  sink.record(sample("guard_latency_us", latencyUs, labels));
  for (const name of counterFor(id, r.verdict, r.fallback)) sink.record(sample(name, 1, labels));
  for (const s of r.metrics) sink.record(s);
}
