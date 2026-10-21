import { describe, expect, it } from "vitest";
import { createMemoryMetrics, seriesKey } from "./memory.js";

describe("createMemoryMetrics", () => {
  it("sums counter increments per series, defaulting to 1", () => {
    const metrics = createMemoryMetrics();
    const turns = metrics.counter("aporia_turns_total", "Turns.", ["outcome"]);
    turns.inc({ outcome: "completed" });
    turns.inc({ outcome: "completed" }, 4);
    turns.inc({ outcome: "failed" });
    expect(metrics.counterValue("aporia_turns_total", { outcome: "completed" })).toBe(5);
    expect(metrics.counterValue("aporia_turns_total", { outcome: "failed" })).toBe(1);
  });

  it("reports 0 for a series that never received a sample", () => {
    const metrics = createMemoryMetrics();
    expect(metrics.counterValue("aporia_unknown_total", { outcome: "completed" })).toBe(0);
  });

  it("treats the order of label names as irrelevant", () => {
    const metrics = createMemoryMetrics();
    const counter = metrics.counter("aporia_pairs_total", "Pairs.", ["a", "b"]);
    counter.inc({ a: "1", b: "2" });
    counter.inc({ b: "2", a: "1" });
    expect(metrics.counterValue("aporia_pairs_total", { b: "2", a: "1" })).toBe(2);
  });

  it("keeps histogram observations in order, per series", () => {
    const metrics = createMemoryMetrics();
    const latency = metrics.histogram("aporia_guard_latency_us", "Latency.", [100]);
    latency.observe(40);
    latency.observe(250);
    expect(metrics.observations("aporia_guard_latency_us")).toEqual([40, 250]);
    expect(metrics.observations("aporia_guard_latency_us", { route: "x" })).toEqual([]);
  });

  it("separates observations that carry labels from those that do not", () => {
    const metrics = createMemoryMetrics();
    const latency = metrics.histogram("aporia_latency", "Latency.", [1]);
    latency.observe(1);
    latency.observe(2, { route: "turn" });
    expect(metrics.observations("aporia_latency")).toEqual([1]);
    expect(metrics.observations("aporia_latency", { route: "turn" })).toEqual([2]);
  });

  it("renders no exposition text and answers with the Prometheus content type", async () => {
    const metrics = createMemoryMetrics();
    metrics.counter("aporia_turns_total", "Turns.", []).inc({});
    expect(await metrics.render()).toBe("");
    expect(metrics.contentType).toMatch(/^text\/plain/u);
  });
});

describe("seriesKey", () => {
  it("is empty for no labels and sorts label names", () => {
    expect(seriesKey()).toBe("");
    expect(seriesKey({ outcome: "failed", a: "1" })).toBe("a=1,outcome=failed");
  });
});
