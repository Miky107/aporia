/** Label values of one sample. Label names are fixed when the instrument is declared. */
export type MetricLabels = Readonly<Record<string, string>>;

/** A monotonic counter. `inc` adds a non-negative `value` (default 1) to the series identified by `labels`. */
export interface Counter {
  inc(labels: MetricLabels, value?: number): void;
}

/** A histogram with fixed upper bounds. `observe` records one sample in the series identified by `labels`. */
export interface Histogram {
  observe(value: number, labels?: MetricLabels): void;
}

/** The metrics backend of the api. Instruments are declared once; `render` produces the exposition text. */
export interface Metrics {
  /** Content type of `render`'s output (Prometheus text exposition). */
  readonly contentType: string;
  counter(name: string, help: string, labelNames: readonly string[]): Counter;
  histogram(name: string, help: string, buckets: readonly number[]): Histogram;
  render(): Promise<string>;
}

/** The instruments the api records. Declared once from a `Metrics` backend in `adapters/metrics/registry.ts`. */
export interface AporiaMetrics {
  /** Session events persisted through the event store, by event type. */
  readonly sessionEvents: Counter;
  /** Tutor turns, by outcome. */
  readonly turns: Counter;
  /** Wall-clock duration of a tutor turn. */
  readonly turnDuration: Histogram;
  /** Safety metric counts reported by the guardrails kit, by metric name. */
  readonly guardEvents: Counter;
  /** Guard pipeline latency in microseconds. */
  readonly guardLatency: Histogram;
  /** Activation funnel steps reached, by step. */
  readonly funnelSteps: Counter;
  /** Seconds from thread creation to the first prediction. */
  readonly timeToFirstPrediction: Histogram;
  /** Study material intake attempts, by origin and outcome. */
  readonly materialUploads: Counter;
  /** Study material ingestion runs, by kind and outcome. */
  readonly materialIngests: Counter;
  /** Wall-clock duration of one ingestion run, by kind. */
  readonly materialIngestDuration: Histogram;
}
