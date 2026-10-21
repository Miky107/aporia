import type { Counter, Histogram, MetricLabels, Metrics } from "../../ports/metrics.js";

/** Test backend: keeps every sample so assertions can read the totals back. It renders no exposition text. */
export interface MemoryMetrics extends Metrics {
  /** Current total of one counter series; 0 when the series never received a sample. */
  counterValue(name: string, labels?: MetricLabels): number;
  /** Every value observed by one histogram series, in order. */
  observations(name: string, labels?: MetricLabels): readonly number[];
}

/** Stable key of a label set: sorted by name so that `{a, b}` and `{b, a}` address the same series. */
export function seriesKey(labels: MetricLabels = {}): string {
  return Object.entries(labels)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, value]) => `${name}=${value}`)
    .join(",");
}

export function createMemoryMetrics(): MemoryMetrics {
  const counters = new Map<string, Map<string, number>>();
  const histograms = new Map<string, Map<string, number[]>>();

  const counterSeries = (name: string): Map<string, number> => getOrCreate(counters, name);
  const histogramSeries = (name: string): Map<string, number[]> => getOrCreate(histograms, name);

  return {
    contentType: "text/plain; version=0.0.4; charset=utf-8",
    counter: (name): Counter => ({
      inc: (labels, value = 1) => {
        const series = counterSeries(name);
        const key = seriesKey(labels);
        series.set(key, (series.get(key) ?? 0) + value);
      },
    }),
    histogram: (name): Histogram => ({
      observe: (value, labels) => {
        const series = histogramSeries(name);
        const key = seriesKey(labels);
        series.set(key, [...(series.get(key) ?? []), value]);
      },
    }),
    render: () => Promise.resolve(""),
    counterValue: (name, labels) => counters.get(name)?.get(seriesKey(labels)) ?? 0,
    observations: (name, labels) => histograms.get(name)?.get(seriesKey(labels)) ?? [],
  };
}

function getOrCreate<T>(map: Map<string, Map<string, T>>, name: string): Map<string, T> {
  const existing = map.get(name);
  if (existing !== undefined) return existing;
  const created = new Map<string, T>();
  map.set(name, created);
  return created;
}
