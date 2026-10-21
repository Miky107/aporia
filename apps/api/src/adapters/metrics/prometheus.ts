import {
  Counter as PromCounter,
  Histogram as PromHistogram,
  Registry,
} from "@prometheus-io/client";
import type { Counter, Histogram, MetricLabels, Metrics } from "../../ports/metrics.js";

/** Records into a private registry, so every composed root owns its own series. */
export function createPrometheusMetrics(): Metrics {
  const registry = new Registry();
  return {
    contentType: registry.contentType,
    counter: (name, help, labelNames) => promCounter(registry, name, help, labelNames),
    histogram: (name, help, buckets) => promHistogram(registry, name, help, buckets),
    render: () => registry.metrics(),
  };
}

function promCounter(
  registry: Registry,
  name: string,
  help: string,
  labelNames: readonly string[],
): Counter {
  const instrument = new PromCounter({
    name,
    help,
    labelNames: [...labelNames],
    registers: [registry],
  });
  return {
    inc: (labels: MetricLabels, value = 1) => {
      instrument.inc(labels, value);
    },
  };
}

function promHistogram(
  registry: Registry,
  name: string,
  help: string,
  buckets: readonly number[],
): Histogram {
  const instrument = new PromHistogram<string>({
    name,
    help,
    buckets: [...buckets],
    registers: [registry],
  });
  return {
    observe: (value: number, labels?: MetricLabels) => {
      if (labels === undefined) instrument.observe(value);
      else instrument.observe(labels, value);
    },
  };
}
