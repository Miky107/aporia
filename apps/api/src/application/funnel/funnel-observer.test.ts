import { describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import type { Logger } from "../../ports/observability.js";
import { interpreted, momentCreated, turnCompleted } from "../../test-support/funnel-events.js";
import type { FunnelSignal } from "./funnel-model.js";
import { createFunnelObserver, type FunnelInstruments } from "./funnel-observer.js";

const T0 = new Date("2026-10-20T10:00:00.000Z");
const OWNER = "owner-7f3a9c";
const THREAD = "thread-91c2de";
const SESSION = "session-44deab";

const after = (seconds: number): Date => new Date(T0.getTime() + seconds * 1000);

const journey: readonly FunnelSignal[] = [
  { kind: "thread.created", learnerKey: OWNER, threadId: THREAD, at: T0 },
  { kind: "session.started", learnerKey: OWNER, threadId: THREAD, sessionId: SESSION, at: T0 },
  { kind: "session.event", sessionId: SESSION, event: momentCreated(0), at: T0 },
  { kind: "session.event", sessionId: SESSION, event: turnCompleted(1), at: T0 },
  { kind: "session.event", sessionId: SESSION, event: interpreted(2, "prediction"), at: after(40) },
  {
    kind: "session.event",
    sessionId: SESSION,
    event: interpreted(3, "justification"),
    at: after(60),
  },
];

interface Recording {
  readonly instruments: FunnelInstruments;
  /** Total per `step` label. */
  readonly steps: Map<string, number>;
  readonly predictionTimes: number[];
  /** Every label value any instrument received. */
  readonly labelValues: string[];
}

function recordingInstruments(): Recording {
  const steps = new Map<string, number>();
  const predictionTimes: number[] = [];
  const labelValues: string[] = [];
  return {
    steps,
    predictionTimes,
    labelValues,
    instruments: {
      funnelSteps: {
        inc(labels, value = 1) {
          labelValues.push(...Object.values(labels));
          const step = labels.step ?? "";
          steps.set(step, (steps.get(step) ?? 0) + value);
        },
      },
      timeToFirstPrediction: {
        observe(value, labels) {
          predictionTimes.push(value);
          labelValues.push(...Object.values(labels ?? {}));
        },
      },
    },
  };
}

describe("createFunnelObserver", () => {
  it("counts each step once across replays and records the prediction time", () => {
    const recording = recordingInstruments();
    const observer = createFunnelObserver({ metrics: recording.instruments, logger: silentLogger });
    for (const signal of [...journey, ...journey]) observer.observe(signal);

    expect(Object.fromEntries(recording.steps)).toEqual({
      first_goal: 1,
      first_figure_seen: 1,
      session_turn: 1,
      first_answer: 1,
      activation: 1,
    });
    expect(recording.predictionTimes).toEqual([40]);
  });

  it("keeps learner, thread and session ids out of every metric label", () => {
    const recording = recordingInstruments();
    const observer = createFunnelObserver({ metrics: recording.instruments, logger: silentLogger });
    for (const signal of journey) observer.observe(signal);

    expect(recording.labelValues).not.toContain(OWNER);
    expect(recording.labelValues).not.toContain(THREAD);
    expect(recording.labelValues).not.toContain(SESSION);
    expect(recording.labelValues.every((value) => /^[a-z_]+$/.test(value))).toBe(true);
  });

  it("drops a failing observation, logs it, and keeps observing", () => {
    const warnings: string[] = [];
    const logger: Logger = {
      ...silentLogger,
      warn: (_fields, message) => {
        warnings.push(message);
      },
    };
    const recording = recordingInstruments();
    let failNext = true;
    const flaky: FunnelInstruments = {
      ...recording.instruments,
      funnelSteps: {
        inc: (labels, value) => {
          if (failNext) {
            failNext = false;
            throw new Error("sink unavailable");
          }
          recording.instruments.funnelSteps.inc(labels, value);
        },
      },
    };
    const observer = createFunnelObserver({ metrics: flaky, logger });

    expect(() => {
      for (const signal of journey) observer.observe(signal);
    }).not.toThrow();
    expect(warnings).toEqual(["funnel observation failed"]);
    expect(Object.fromEntries(recording.steps)).toEqual({
      first_figure_seen: 1,
      session_turn: 1,
      first_answer: 1,
      activation: 1,
    });
  });
});
