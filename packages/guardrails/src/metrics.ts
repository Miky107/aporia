// The 15 safety metrics of R-08 §8.2 and the MetricsSink port.
export const SAFETY_METRICS = [
  "injection_flag_rate",
  "guard_block_rate",
  "safety_escalation_count",
  "answer_leak_rate",
  "repair_rate",
  "invalid_output_rate",
  "pii_redaction_count",
  "lang_not_allowed_output_rate",
  "verdict_lexicon_hits",
  "dangling_ref_count",
  "cost_per_turn_usd",
  "budget_exhausted_rate",
  "rate_limited_rate",
  "privacy_route_denied_count",
  "guard_latency_us",
] as const;

export type SafetyMetric = (typeof SAFETY_METRICS)[number];

export interface MetricSample {
  readonly name: SafetyMetric;
  readonly value: number;
  readonly labels?: Readonly<Record<string, string>>;
}

/** Port: the composition root forwards samples to OTel / events. Content is never included. */
export interface MetricsSink {
  record(sample: MetricSample): void;
}

export const noopMetrics: MetricsSink = { record: () => undefined };

export function memoryMetrics(): MetricsSink & { readonly samples: MetricSample[] } {
  const samples: MetricSample[] = [];
  return { samples, record: (s) => void samples.push(s) };
}

export const sample = (name: SafetyMetric, value = 1, labels?: Readonly<Record<string, string>>): MetricSample =>
  labels === undefined ? { name, value } : { name, value, labels };
