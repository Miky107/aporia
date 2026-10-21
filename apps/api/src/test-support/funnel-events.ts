import type {
  InterpretationMadePayload,
  MomentCreatedPayload,
  SessionEvent,
} from "@aporia/core/generated";

/** Builders for stamped session events. Only the fields the funnel reads are meaningful; the rest is inert filler. */

const TS = "2026-10-20T10:00:00.000Z";

export type Intent = InterpretationMadePayload["intent"];

export function momentCreated(seq: number): SessionEvent {
  return {
    event: "moment.created",
    data: {
      seq,
      schemaVersion: "1",
      ts: TS,
      turnId: `turn-${String(seq)}`,
      createdAt: TS,
      id: "00000000-0000-4000-8000-000000000001",
      sessionId: "00000000-0000-4000-8000-000000000002",
      threadId: "00000000-0000-4000-8000-000000000003",
      title: "Figure",
      userParams: {},
    } as MomentCreatedPayload,
  };
}

export function turnCompleted(seq: number): SessionEvent {
  return {
    event: "turn.completed",
    data: {
      seq,
      schemaVersion: "1",
      ts: TS,
      turnId: `turn-${String(seq)}`,
      awaiting: "learner",
      degraded: false,
      reason: "done",
    },
  };
}

export function interpreted(seq: number, intent: Intent, needsClarification = false): SessionEvent {
  return {
    event: "interpretation.made",
    data: {
      seq,
      schemaVersion: "1",
      ts: TS,
      turnId: `turn-${String(seq)}`,
      utteranceId: `utterance-${String(seq)}`,
      confidence: 0.9,
      intent,
      needsClarification,
    },
  };
}

/** An event the funnel does not read. */
export function systemTick(seq: number): SessionEvent {
  return { event: "system.tick", data: { now: TS, schemaVersion: "1", seq, ts: TS, turnId: "" } };
}
