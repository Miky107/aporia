import { SAFETY_METRICS, type MetricSample, type SafetyMetric } from "@aporia/guardrails";
import { describe, expect, it } from "vitest";
import { declareAporiaMetrics, DECLARED_COUNTERS, DECLARED_HISTOGRAMS } from "./registry.js";
import { createMemoryMetrics, type MemoryMetrics } from "./memory.js";
import { guardMetricsSink } from "./guard-sink.js";

function setup(): { memory: MemoryMetrics; record: (sample: MetricSample) => void } {
  const memory = createMemoryMetrics();
  const sink = guardMetricsSink(declareAporiaMetrics(memory));
  return {
    memory,
    record: (sample) => {
      sink.record(sample);
    },
  };
}

const GUARD_EVENTS = DECLARED_COUNTERS.guardEvents.name;
const GUARD_LATENCY = DECLARED_HISTOGRAMS.guardLatency.name;

describe("guardMetricsSink", () => {
  it("counts a safety metric under its name, adding the sample value", () => {
    const { memory, record } = setup();
    record({ name: "injection_flag_rate", value: 1 });
    record({ name: "pii_redaction_count", value: 3 });
    expect(memory.counterValue(GUARD_EVENTS, { metric: "injection_flag_rate" })).toBe(1);
    expect(memory.counterValue(GUARD_EVENTS, { metric: "pii_redaction_count" })).toBe(3);
  });

  it("forwards guard_latency_us to the latency histogram and never to the counter", () => {
    const { memory, record } = setup();
    record({ name: "guard_latency_us", value: 420 });
    expect(memory.observations(GUARD_LATENCY)).toEqual([420]);
    expect(memory.counterValue(GUARD_EVENTS, { metric: "guard_latency_us" })).toBe(0);
  });

  it("forwards every other known safety metric to the counter", () => {
    const { memory, record } = setup();
    for (const name of SAFETY_METRICS) {
      if (name !== "guard_latency_us") record({ name, value: 1 });
    }
    for (const name of SAFETY_METRICS) {
      if (name !== "guard_latency_us")
        expect(memory.counterValue(GUARD_EVENTS, { metric: name })).toBe(1);
    }
  });

  it("drops a sample whose name is not a safety metric", () => {
    const { memory, record } = setup();
    // The guardrails kit only emits SafetyMetric names; the cast checks the defensive branch.
    record({ name: "not_a_metric" as SafetyMetric, value: 1 });
    expect(memory.counterValue(GUARD_EVENTS, { metric: "not_a_metric" })).toBe(0);
  });

  it("drops samples with a negative, NaN or infinite value", () => {
    const { memory, record } = setup();
    for (const value of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      record({ name: "repair_rate", value });
      record({ name: "guard_latency_us", value });
    }
    expect(memory.counterValue(GUARD_EVENTS, { metric: "repair_rate" })).toBe(0);
    expect(memory.observations(GUARD_LATENCY)).toEqual([]);
  });

  it("accepts a zero value, which a counter and a histogram may hold", () => {
    const { memory, record } = setup();
    record({ name: "guard_latency_us", value: 0 });
    expect(memory.observations(GUARD_LATENCY)).toEqual([0]);
  });
});
