import type { Tutor, TurnInput, TurnResult, TutorSink } from "@aporia/tutor";
import { describe, expect, it } from "vitest";
import { createMemoryMetrics } from "./memory.js";
import { declareAporiaMetrics, DECLARED_COUNTERS, DECLARED_HISTOGRAMS } from "./registry.js";
import { withTurnMetrics } from "./turn-metrics.js";

const TURNS = DECLARED_COUNTERS.turns.name;
const DURATION = DECLARED_HISTOGRAMS.turnDuration.name;

const INPUT = { turnId: "turn-1" } as unknown as TurnInput;
const SINK: TutorSink = { emit: () => undefined };
const SIGNAL = new AbortController().signal;
const RESULT = { status: "done" } as unknown as TurnResult;

/** A clock that returns the given readings in order, one per call. */
function readings(...values: number[]): () => number {
  let next = 0;
  return () => {
    const value = values[next] ?? values[values.length - 1] ?? 0;
    next += 1;
    return value;
  };
}

function setup(tutor: Tutor, clock: () => number) {
  const memory = createMemoryMetrics();
  const metrics = declareAporiaMetrics(memory);
  return { memory, decorated: withTurnMetrics(tutor, metrics, clock) };
}

describe("withTurnMetrics", () => {
  it("counts a resolved turn as completed and observes its duration in seconds", async () => {
    const { memory, decorated } = setup(
      { runTurn: () => Promise.resolve(RESULT) },
      readings(1_000, 1_500),
    );
    await decorated.runTurn(INPUT, SINK, SIGNAL);
    expect(memory.counterValue(TURNS, { outcome: "completed" })).toBe(1);
    expect(memory.observations(DURATION)).toEqual([0.5]);
  });

  it("counts a throwing turn as failed, records its duration and rethrows the same error", async () => {
    const boom = new Error("model unavailable");
    const { memory, decorated } = setup(
      { runTurn: () => Promise.reject(boom) },
      readings(0, 2_000),
    );
    await expect(decorated.runTurn(INPUT, SINK, SIGNAL)).rejects.toBe(boom);
    expect(memory.counterValue(TURNS, { outcome: "failed" })).toBe(1);
    expect(memory.counterValue(TURNS, { outcome: "completed" })).toBe(0);
    expect(memory.observations(DURATION)).toEqual([2]);
  });

  it("returns the inner result unchanged and passes the input, sink and signal through", async () => {
    const seen: unknown[] = [];
    const tutor: Tutor = {
      runTurn: (input, sink, signal) => {
        seen.push(input, sink, signal);
        return Promise.resolve(RESULT);
      },
    };
    const { decorated } = setup(tutor, readings(0, 0));
    await expect(decorated.runTurn(INPUT, SINK, SIGNAL)).resolves.toBe(RESULT);
    expect(seen).toEqual([INPUT, SINK, SIGNAL]);
  });

  it("accumulates one count per turn across turns", async () => {
    const { memory, decorated } = setup(
      { runTurn: () => Promise.resolve(RESULT) },
      readings(0, 100, 100, 300),
    );
    await decorated.runTurn(INPUT, SINK, SIGNAL);
    await decorated.runTurn(INPUT, SINK, SIGNAL);
    expect(memory.counterValue(TURNS, { outcome: "completed" })).toBe(2);
    expect(memory.observations(DURATION)).toEqual([0.1, 0.2]);
  });
});
