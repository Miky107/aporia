import { SAFETY_METRICS, type MetricSample, type MetricsSink } from "@aporia/guardrails";
import type { AporiaMetrics } from "../../ports/metrics.js";

const LATENCY_METRIC = "guard_latency_us";
const KNOWN_METRICS: ReadonlySet<string> = new Set<string>(SAFETY_METRICS);

/**
 * Forwards guardrails samples to the registry. `guard_latency_us` feeds the latency histogram; every other safety
 * metric is a count and increments `aporia_guard_events_total{metric}`. Samples with an unknown name, a negative
 * value or a non-finite value are dropped: counters cannot decrease and the label set stays bounded.
 */
export function guardMetricsSink(
  metrics: Pick<AporiaMetrics, "guardEvents" | "guardLatency">,
): MetricsSink {
  return {
    record: (sample) => {
      recordGuardSample(metrics, sample);
    },
  };
}

export function recordGuardSample(
  metrics: Pick<AporiaMetrics, "guardEvents" | "guardLatency">,
  sample: MetricSample,
): void {
  if (!KNOWN_METRICS.has(sample.name) || !isNonNegativeFinite(sample.value)) return;
  if (sample.name === LATENCY_METRIC) metrics.guardLatency.observe(sample.value);
  else metrics.guardEvents.inc({ metric: sample.name }, sample.value);
}

function isNonNegativeFinite(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}
