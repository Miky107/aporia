import type { MetricGroup } from "@aporia/core/generated";
import type { AporiaMetrics, Metrics } from "../../ports/metrics.js";

/** Names, labels and buckets are a contract with the infra dashboards. Change them only together with those dashboards. */

/** The metrics.yaml entry a declared series measures. Absent when the series is a raw count with no contract entry. */
export interface ContractRef {
  readonly group: MetricGroup;
  readonly name: string;
}

export interface MetricDeclaration {
  readonly name: string;
  readonly help: string;
  readonly labelNames: readonly string[];
  readonly contract?: ContractRef;
}

export interface HistogramDeclaration extends MetricDeclaration {
  readonly buckets: readonly number[];
}

/** Seconds from 100 ms to a minute: a tutor turn spans a few model calls. */
export const TURN_DURATION_BUCKETS_SECONDS: readonly number[] = [
  0.1, 0.25, 0.5, 1, 2.5, 5, 10, 20, 30, 60,
];

/** Microseconds around the 500 us per-guard target of metrics.yaml (`safety.guard_latency_us`). */
export const GUARD_LATENCY_BUCKETS_US: readonly number[] = [
  25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 50000,
];

/** Seconds from thread creation to the first prediction; 90 s is the activation target of metrics.yaml. */
export const TIME_TO_FIRST_PREDICTION_BUCKETS_SECONDS: readonly number[] = [
  5, 15, 30, 45, 60, 90, 120, 180, 300, 600,
];

/** Seconds from a quarter second to five minutes: a large PDF parses and embeds in well under a minute on a laptop. */
export const MATERIAL_INGEST_BUCKETS_SECONDS: readonly number[] = [
  0.25, 0.5, 1, 2.5, 5, 10, 20, 30, 60, 120, 300,
];

export const DECLARED_COUNTERS = {
  sessionEvents: {
    name: "aporia_session_events_total",
    help: "Session events persisted through the event store, by event type (other when the type is not in the catalog).",
    labelNames: ["type"],
  },
  turns: {
    name: "aporia_turns_total",
    help: "Tutor turns by outcome: completed when the turn resolved, failed when it threw.",
    labelNames: ["outcome"],
  },
  guardEvents: {
    name: "aporia_guard_events_total",
    help: "Guardrail safety metric samples by metric name (the SAFETY_METRICS names).",
    labelNames: ["metric"],
  },
  funnelSteps: {
    name: "aporia_funnel_steps_total",
    help: "Activation funnel steps reached by learners, by step.",
    labelNames: ["step"],
  },
  materialUploads: {
    name: "aporia_materials_uploads_total",
    help: "Study material intake attempts by origin (upload, url or git) and outcome (created, duplicate, a rejection code or error).",
    labelNames: ["origin", "outcome"],
  },
  materialIngests: {
    name: "aporia_materials_ingests_total",
    help: "Study material ingestion runs by kind and outcome (ready, failed or skipped when the material was no longer queued).",
    labelNames: ["kind", "outcome"],
  },
} satisfies Record<string, MetricDeclaration>;

export const DECLARED_HISTOGRAMS = {
  turnDuration: {
    name: "aporia_turn_duration_seconds",
    help: "Wall-clock duration of a tutor turn, in seconds.",
    labelNames: [],
    buckets: TURN_DURATION_BUCKETS_SECONDS,
  },
  guardLatency: {
    name: "aporia_guard_latency_us",
    help: "Guard pipeline latency, in microseconds.",
    labelNames: [],
    buckets: GUARD_LATENCY_BUCKETS_US,
    contract: { group: "safety", name: "guard_latency_us" },
  },
  timeToFirstPrediction: {
    name: "aporia_time_to_first_prediction_seconds",
    help: "Seconds from thread creation to the first prediction of a learner.",
    labelNames: [],
    buckets: TIME_TO_FIRST_PREDICTION_BUCKETS_SECONDS,
    contract: { group: "activation", name: "time_to_first_prediction_s" },
  },
  materialIngestDuration: {
    name: "aporia_materials_ingest_duration_seconds",
    help: "Wall-clock duration of one study material ingestion run (parse, chunk, embed, summarise), in seconds.",
    labelNames: [],
    buckets: MATERIAL_INGEST_BUCKETS_SECONDS,
  },
} satisfies Record<string, HistogramDeclaration>;

/** Every declared series, counters first. The contract test walks this list. */
export const DECLARED_METRICS: readonly MetricDeclaration[] = [
  ...Object.values(DECLARED_COUNTERS),
  ...Object.values(DECLARED_HISTOGRAMS),
];

/** Creates each declared instrument once on `metrics`. Call it once per backend: names must stay unique. */
export function declareAporiaMetrics(metrics: Metrics): AporiaMetrics {
  return {
    sessionEvents: metrics.counter(
      DECLARED_COUNTERS.sessionEvents.name,
      DECLARED_COUNTERS.sessionEvents.help,
      DECLARED_COUNTERS.sessionEvents.labelNames,
    ),
    turns: metrics.counter(
      DECLARED_COUNTERS.turns.name,
      DECLARED_COUNTERS.turns.help,
      DECLARED_COUNTERS.turns.labelNames,
    ),
    guardEvents: metrics.counter(
      DECLARED_COUNTERS.guardEvents.name,
      DECLARED_COUNTERS.guardEvents.help,
      DECLARED_COUNTERS.guardEvents.labelNames,
    ),
    turnDuration: metrics.histogram(
      DECLARED_HISTOGRAMS.turnDuration.name,
      DECLARED_HISTOGRAMS.turnDuration.help,
      DECLARED_HISTOGRAMS.turnDuration.buckets,
    ),
    guardLatency: metrics.histogram(
      DECLARED_HISTOGRAMS.guardLatency.name,
      DECLARED_HISTOGRAMS.guardLatency.help,
      DECLARED_HISTOGRAMS.guardLatency.buckets,
    ),
    funnelSteps: metrics.counter(
      DECLARED_COUNTERS.funnelSteps.name,
      DECLARED_COUNTERS.funnelSteps.help,
      DECLARED_COUNTERS.funnelSteps.labelNames,
    ),
    timeToFirstPrediction: metrics.histogram(
      DECLARED_HISTOGRAMS.timeToFirstPrediction.name,
      DECLARED_HISTOGRAMS.timeToFirstPrediction.help,
      DECLARED_HISTOGRAMS.timeToFirstPrediction.buckets,
    ),
    materialUploads: metrics.counter(
      DECLARED_COUNTERS.materialUploads.name,
      DECLARED_COUNTERS.materialUploads.help,
      DECLARED_COUNTERS.materialUploads.labelNames,
    ),
    materialIngests: metrics.counter(
      DECLARED_COUNTERS.materialIngests.name,
      DECLARED_COUNTERS.materialIngests.help,
      DECLARED_COUNTERS.materialIngests.labelNames,
    ),
    materialIngestDuration: metrics.histogram(
      DECLARED_HISTOGRAMS.materialIngestDuration.name,
      DECLARED_HISTOGRAMS.materialIngestDuration.help,
      DECLARED_HISTOGRAMS.materialIngestDuration.buckets,
    ),
  };
}
