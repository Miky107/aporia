import type { SessionEvent } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import {
  interpreted,
  momentCreated,
  systemTick,
  turnCompleted,
} from "../../test-support/funnel-events.js";
import type {
  FunnelMetric,
  FunnelSignal,
  FunnelStep,
  FunnelWrite,
  LearnerEntry,
  SessionEntry,
  ThreadEntry,
} from "./funnel-model.js";
import { reduceFunnel } from "./funnel-reducer.js";

const T0 = new Date("2026-10-20T10:00:00.000Z");
const LEARNER = "learner-a";
const THREAD = "thread-1";
const S1 = "session-1";
const S2 = "session-2";

interface MutableState {
  readonly learners: Map<string, LearnerEntry>;
  readonly threads: Map<string, ThreadEntry>;
  readonly sessions: Map<string, SessionEntry>;
}

const emptyState = (): MutableState => ({
  learners: new Map(),
  threads: new Map(),
  sessions: new Map(),
});

function applyWrite(write: FunnelWrite, state: MutableState): void {
  if (write.table === "learners") state.learners.set(write.key, write.entry);
  if (write.table === "threads") state.threads.set(write.key, write.entry);
  if (write.table === "sessions") state.sessions.set(write.key, write.entry);
}

/** Feeds signals through the reducer, applying its writes the way the observer does. Returns the metrics in order. */
function replay(
  signals: readonly FunnelSignal[],
  state: MutableState = emptyState(),
): FunnelMetric[] {
  const metrics: FunnelMetric[] = [];
  for (const signal of signals) {
    const transition = reduceFunnel(state, signal);
    for (const write of transition.writes) applyWrite(write, state);
    metrics.push(...transition.metrics);
  }
  return metrics;
}

const after = (seconds: number): Date => new Date(T0.getTime() + seconds * 1000);
const step = (name: FunnelStep): FunnelMetric => ({ kind: "step", step: name });

const created = (threadId = THREAD): FunnelSignal => ({
  kind: "thread.created",
  learnerKey: LEARNER,
  threadId,
  at: T0,
});
const started = (sessionId: string, at: Date = T0, threadId = THREAD): FunnelSignal => ({
  kind: "session.started",
  learnerKey: LEARNER,
  threadId,
  sessionId,
  at,
});
const eventIn = (sessionId: string, payload: SessionEvent, at: Date = T0): FunnelSignal => ({
  kind: "session.event",
  sessionId,
  event: payload,
  at,
});

/** Every milestone once, in SPEC-17 §2 order, plus the counters that follow the first answer. */
const firstSessionJourney: readonly FunnelSignal[] = [
  created(),
  started(S1),
  eventIn(S1, momentCreated(0)),
  eventIn(S1, turnCompleted(1)),
  eventIn(S1, interpreted(2, "prediction"), after(40)),
  eventIn(S1, interpreted(3, "justification")),
  eventIn(S1, turnCompleted(4)),
];

describe("reduceFunnel: milestones", () => {
  it("emits each step once, in journey order, with the prediction time", () => {
    expect(replay(firstSessionJourney)).toEqual([
      step("first_goal"),
      step("first_figure_seen"),
      step("session_turn"),
      step("first_answer"),
      { kind: "time_to_first_prediction", seconds: 40 },
      step("activation"),
      step("session_turn"),
    ]);
  });

  it("does not repeat a milestone for later figures, answers or predictions in the same session", () => {
    const more: FunnelSignal[] = [
      eventIn(S1, momentCreated(5)),
      eventIn(S1, interpreted(6, "prediction")),
      eventIn(S1, interpreted(7, "justification")),
    ];
    expect(replay([...firstSessionJourney, ...more])).toEqual(replay(firstSessionJourney));
  });

  it("returns no metrics when the same events are replayed against the same state", () => {
    const state = emptyState();
    expect(replay(firstSessionJourney, state).length).toBeGreaterThan(0);
    expect(replay(firstSessionJourney, state)).toEqual([]);
  });

  it("skips a session event whose seq was already applied", () => {
    expect(
      replay([started(S1), eventIn(S1, turnCompleted(0)), eventIn(S1, turnCompleted(0))]),
    ).toEqual([step("session_turn")]);
  });

  it("counts first_goal once per learner, not per thread", () => {
    expect(replay([created(THREAD), created("thread-2")])).toEqual([step("first_goal")]);
  });

  it("counts first_figure_seen once per learner", () => {
    expect(
      replay([
        created(),
        started(S1),
        eventIn(S1, momentCreated(0)),
        eventIn(S1, momentCreated(1)),
      ]),
    ).toEqual([step("first_goal"), step("first_figure_seen")]);
  });
});

describe("reduceFunnel: activation", () => {
  it("needs a justification after a prediction, and the prediction alone is not enough", () => {
    expect(
      replay([
        started(S1),
        eventIn(S1, interpreted(0, "justification")),
        eventIn(S1, interpreted(1, "prediction")),
        eventIn(S1, interpreted(2, "justification")),
      ]),
    ).toEqual([step("first_answer"), step("activation")]);
  });

  it("does not activate when prediction and justification fall in different sessions", () => {
    expect(
      replay([
        started(S1),
        eventIn(S1, interpreted(0, "prediction")),
        started(S2),
        eventIn(S2, interpreted(0, "justification")),
      ]),
    ).toEqual([step("first_answer")]);
  });

  it("does not activate outside the learner's first session", () => {
    expect(
      replay([
        started(S1),
        started(S2),
        eventIn(S2, interpreted(0, "prediction")),
        eventIn(S2, interpreted(1, "justification")),
      ]),
    ).toEqual([step("first_answer")]);
  });
});

describe("reduceFunnel: first return and clarification", () => {
  it("emits first_return once, on the first session that starts on a later UTC day", () => {
    const nextDay = new Date("2026-10-21T00:30:00.000Z");
    const dayAfter = new Date("2026-10-22T09:00:00.000Z");
    expect(
      replay([
        started(S1),
        started(S2, after(3600)),
        started("session-3", nextDay),
        started("session-4", dayAfter),
      ]),
    ).toEqual([step("first_return")]);
  });

  it("counts session_turn and session_clarification only in the first session", () => {
    expect(
      replay([
        created(),
        started(S1),
        eventIn(S1, turnCompleted(0)),
        eventIn(S1, interpreted(1, "question", true)),
        started(S2),
        eventIn(S2, turnCompleted(0)),
        eventIn(S2, interpreted(1, "question", true)),
      ]),
    ).toEqual([step("first_goal"), step("session_turn"), step("session_clarification")]);
  });
});

describe("reduceFunnel: time to first prediction", () => {
  it("is measured from thread creation and emitted once per thread", () => {
    const metrics = replay([
      created(),
      started(S1),
      eventIn(S1, interpreted(0, "prediction"), after(90)),
      started(S2),
      eventIn(S2, interpreted(0, "prediction"), after(200)),
    ]);
    expect(metrics.filter((metric) => metric.kind === "time_to_first_prediction")).toEqual([
      { kind: "time_to_first_prediction", seconds: 90 },
    ]);
  });

  it("is skipped when the thread was created before this process, but the answer still counts", () => {
    const metrics = replay([started(S1), eventIn(S1, interpreted(0, "prediction"), after(90))]);
    expect(metrics).toEqual([step("first_answer")]);
  });

  it("clamps a negative duration to zero", () => {
    const metrics = replay([
      created(),
      started(S1),
      eventIn(S1, interpreted(0, "prediction"), after(-5)),
    ]);
    expect(metrics).toContainEqual({ kind: "time_to_first_prediction", seconds: 0 });
  });
});

describe("reduceFunnel: ignored input", () => {
  it("ignores session events for sessions it has not seen", () => {
    expect(replay([eventIn("unknown", momentCreated(0))])).toEqual([]);
  });

  it("ignores event types the funnel does not read", () => {
    expect(replay([created(), started(S1), eventIn(S1, systemTick(0))])).toEqual([
      step("first_goal"),
    ]);
  });
});
