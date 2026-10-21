import { METRICS } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import type { Metrics } from "../../ports/metrics.js";
import { createMemoryMetrics } from "./memory.js";
import {
  DECLARED_COUNTERS,
  DECLARED_HISTOGRAMS,
  DECLARED_METRICS,
  declareAporiaMetrics,
  GUARD_LATENCY_BUCKETS_US,
  MATERIAL_INGEST_BUCKETS_SECONDS,
  TIME_TO_FIRST_PREDICTION_BUCKETS_SECONDS,
  TURN_DURATION_BUCKETS_SECONDS,
} from "./registry.js";

describe("declared metrics", () => {
  it("gives every series a unique aporia_ name in snake case", () => {
    const names = DECLARED_METRICS.map((metric) => metric.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^aporia_[a-z_]+$/u);
  });

  it("suffixes counters with _total and histograms with their unit", () => {
    for (const counter of Object.values(DECLARED_COUNTERS))
      expect(counter.name).toMatch(/_total$/u);
    expect(DECLARED_HISTOGRAMS.turnDuration.name).toMatch(/_seconds$/u);
    expect(DECLARED_HISTOGRAMS.guardLatency.name).toMatch(/_us$/u);
    expect(DECLARED_HISTOGRAMS.timeToFirstPrediction.name).toMatch(/_seconds$/u);
  });

  it("names the label set of every counter, and no label for histograms", () => {
    expect(DECLARED_COUNTERS.sessionEvents.labelNames).toEqual(["type"]);
    expect(DECLARED_COUNTERS.turns.labelNames).toEqual(["outcome"]);
    expect(DECLARED_COUNTERS.guardEvents.labelNames).toEqual(["metric"]);
    expect(DECLARED_COUNTERS.funnelSteps.labelNames).toEqual(["step"]);
    for (const histogram of Object.values(DECLARED_HISTOGRAMS))
      expect(histogram.labelNames).toEqual([]);
  });

  it("maps the guard latency and time-to-first-prediction series to their metrics.yaml entries", () => {
    expect(DECLARED_HISTOGRAMS.guardLatency.contract).toEqual({
      group: "safety",
      name: "guard_latency_us",
    });
    expect(DECLARED_HISTOGRAMS.timeToFirstPrediction.contract).toEqual({
      group: "activation",
      name: "time_to_first_prediction_s",
    });
  });

  it("resolves every contract reference against the generated METRICS", () => {
    const refs = DECLARED_METRICS.flatMap((metric) =>
      metric.contract === undefined ? [] : [metric.contract],
    );
    expect(refs).toHaveLength(2);
    for (const ref of refs) expect(METRICS[ref.group]).toHaveProperty([ref.name]);
  });

  it("uses bucket bounds that keep the contract targets inside the histogram range", () => {
    expect(TURN_DURATION_BUCKETS_SECONDS).toEqual(
      [...TURN_DURATION_BUCKETS_SECONDS].sort((a, b) => a - b),
    );
    expect(GUARD_LATENCY_BUCKETS_US).toContain(500);
    expect(TIME_TO_FIRST_PREDICTION_BUCKETS_SECONDS).toContain(90);
  });
});

describe("declareAporiaMetrics", () => {
  it("declares each instrument once with its declared name, labels and buckets", () => {
    const calls = recordingMetrics();
    declareAporiaMetrics(calls.metrics);
    expect(calls.counters).toEqual([
      { name: "aporia_session_events_total", labelNames: ["type"] },
      { name: "aporia_turns_total", labelNames: ["outcome"] },
      { name: "aporia_guard_events_total", labelNames: ["metric"] },
      { name: "aporia_funnel_steps_total", labelNames: ["step"] },
      { name: "aporia_materials_uploads_total", labelNames: ["origin", "outcome"] },
      { name: "aporia_materials_ingests_total", labelNames: ["kind", "outcome"] },
    ]);
    expect(calls.histograms).toEqual([
      { name: "aporia_turn_duration_seconds", buckets: TURN_DURATION_BUCKETS_SECONDS },
      { name: "aporia_guard_latency_us", buckets: GUARD_LATENCY_BUCKETS_US },
      {
        name: "aporia_time_to_first_prediction_seconds",
        buckets: TIME_TO_FIRST_PREDICTION_BUCKETS_SECONDS,
      },
      {
        name: "aporia_materials_ingest_duration_seconds",
        buckets: MATERIAL_INGEST_BUCKETS_SECONDS,
      },
    ]);
  });

  it("builds on a real backend without a duplicate-name error", () => {
    expect(() => declareAporiaMetrics(createMemoryMetrics())).not.toThrow();
  });
});

interface Recorded {
  readonly metrics: Metrics;
  readonly counters: { name: string; labelNames: string[] }[];
  readonly histograms: { name: string; buckets: number[] }[];
}

function recordingMetrics(): Recorded {
  const counters: { name: string; labelNames: string[] }[] = [];
  const histograms: { name: string; buckets: number[] }[] = [];
  const metrics: Metrics = {
    contentType: "text/plain",
    counter: (name, _help, labelNames) => {
      counters.push({ name, labelNames: [...labelNames] });
      return { inc: () => undefined };
    },
    histogram: (name, _help, buckets) => {
      histograms.push({ name, buckets: [...buckets] });
      return { observe: () => undefined };
    },
    render: () => Promise.resolve(""),
  };
  return { metrics, counters, histograms };
}
