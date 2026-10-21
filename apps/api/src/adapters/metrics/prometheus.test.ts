import { describe, expect, it } from "vitest";
import { createPrometheusMetrics } from "./prometheus.js";

describe("createPrometheusMetrics", () => {
  it("renders labelled counter increments in the text exposition format", async () => {
    const metrics = createPrometheusMetrics();
    const turns = metrics.counter("aporia_turns_total", "Tutor turns by outcome.", ["outcome"]);
    turns.inc({ outcome: "completed" });
    turns.inc({ outcome: "completed" }, 2);
    const body = await metrics.render();
    expect(body).toContain("# TYPE aporia_turns_total counter");
    expect(body).toContain('aporia_turns_total{outcome="completed"} 3');
  });

  it("renders a counter without labels with a default increment of 1", async () => {
    const metrics = createPrometheusMetrics();
    metrics.counter("aporia_boots_total", "Process starts.", []).inc({});
    expect(await metrics.render()).toContain("aporia_boots_total 1");
  });

  it("renders histogram buckets, sum and count for observations", async () => {
    const metrics = createPrometheusMetrics();
    const duration = metrics.histogram("aporia_turn_duration_seconds", "Turn duration.", [0.5, 1]);
    duration.observe(0.3);
    duration.observe(2);
    const body = await metrics.render();
    expect(body).toContain('aporia_turn_duration_seconds_bucket{le="0.5"} 1');
    expect(body).toContain('aporia_turn_duration_seconds_bucket{le="+Inf"} 2');
    expect(body).toContain("aporia_turn_duration_seconds_count 2");
  });

  it("answers with the Prometheus text content type", () => {
    expect(createPrometheusMetrics().contentType).toMatch(/^text\/plain; version=0\.0\.4/u);
  });

  it("keeps each backend in its own registry, so two roots may declare the same name", async () => {
    const first = createPrometheusMetrics();
    const second = createPrometheusMetrics();
    first.counter("aporia_turns_total", "Turns.", ["outcome"]).inc({ outcome: "failed" });
    second.counter("aporia_turns_total", "Turns.", ["outcome"]);
    expect(await first.render()).toContain('aporia_turns_total{outcome="failed"} 1');
    expect(await second.render()).not.toContain("failed");
  });

  it("rejects a duplicate name within one backend", () => {
    const metrics = createPrometheusMetrics();
    metrics.counter("aporia_turns_total", "Turns.", ["outcome"]);
    expect(() => metrics.counter("aporia_turns_total", "Turns.", ["outcome"])).toThrow();
  });

  it("rejects a negative counter increment", () => {
    const turns = createPrometheusMetrics().counter("aporia_turns_total", "Turns.", ["outcome"]);
    expect(() => {
      turns.inc({ outcome: "completed" }, -1);
    }).toThrow();
  });
});
