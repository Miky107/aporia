import { describe, expect, it } from "vitest";
import { fromPolicy } from "../registry.js";
import { makeContext } from "../testing.js";

/**
 * Latency budgets from R-08 (p99 < 2 ms per pipeline) are measured in the serial perf lane
 * (`pnpm test:perf`, APORIA_PERF=1): under turbo's parallel unit lane wall-clock figures say
 * nothing about the code. Functional coverage of every guard lives in the other suites.
 */
const PERF = process.env["APORIA_PERF"] === "1";

const kit = fromPolicy({});
const ctx = makeContext({ moment: { state: "awaiting_prediction", expected: { kind: "value", value: 42 } } });
const p99 = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.99)] ?? 0;
const body = "I think the sum grows because each term adds something smaller than the previous one, though I am not sure. ".repeat(40).slice(0, 4096);

/** Best p99 of three rounds: robust against GC pauses and coverage instrumentation on shared CI machines. */
const bestP99 = (fn: () => unknown): number => Math.min(time(fn), time(fn), time(fn));

function time(fn: () => unknown, runs = 200): number {
  for (let i = 0; i < 30; i++) fn();
  const xs: number[] = [];
  for (let i = 0; i < runs; i++) {
    const t = performance.now();
    fn();
    xs.push(performance.now() - t);
  }
  return p99(xs);
}

describe.skipIf(!PERF)("performance (perf lane): p99 < 2 ms per guard on 4 kB", () => {
  const cases: [string, () => unknown][] = [
    ["input pipeline", () => kit.input.check(kit.turn({ text: body }), ctx)],
    ["text pipeline", () => kit.text.check(body, ctx)],
    ["material scan", () => kit.material.check({ source: "material", text: body }, ctx)],
    ["trace PII", () => kit.tracePii.check(body, ctx)],
    ["stream (64-char chunks)", () => {
      const s = kit.stream.start(ctx);
      for (let i = 0; i < body.length; i += 64) s.feed(body.slice(i, i + 64));
      s.end();
    }],
  ];
  it.each(cases)("%s", (_name, fn) => {
    expect(bestP99(fn)).toBeLessThan(2);
  });
});
