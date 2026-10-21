import type { SessionEvent } from "@aporia/core/generated";

/**
 * SPEC-17 §6 funnel, observed from the api's own events. Learner milestones are emitted once per learner, and
 * `time_to_first_prediction_s` once per thread. `session_turn` and `session_clarification` count occurrences in the
 * learner's first session only, so their ratio is first_session_clarification_rate.
 */
export const FUNNEL_STEPS = [
  "first_goal",
  "first_figure_seen",
  "first_answer",
  "activation",
  "first_return",
  "session_turn",
  "session_clarification",
] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];

export type FunnelMetric =
  | { readonly kind: "step"; readonly step: FunnelStep }
  | { readonly kind: "time_to_first_prediction"; readonly seconds: number };

/** Inputs the observer reduces. `learnerKey` is the owner id: it stays in memory and never reaches a metric label. */
export interface ThreadCreatedSignal {
  readonly kind: "thread.created";
  readonly learnerKey: string;
  readonly threadId: string;
  readonly at: Date;
}

export interface SessionStartedSignal {
  readonly kind: "session.started";
  readonly learnerKey: string;
  readonly threadId: string;
  readonly sessionId: string;
  readonly at: Date;
}

export interface SessionEventSignal {
  readonly kind: "session.event";
  readonly sessionId: string;
  readonly event: SessionEvent;
  readonly at: Date;
}

export type FunnelSignal = ThreadCreatedSignal | SessionStartedSignal | SessionEventSignal;

/**
 * Per learner: session and thread counts, the UTC day of the first session, and the milestones already reached.
 * `answerSeen` covers a prediction or a justification (the learner's first answer to a tutor question).
 */
export interface LearnerEntry {
  readonly sessions: number;
  readonly threads: number;
  readonly firstDay: string | undefined;
  readonly returned: boolean;
  readonly figureSeen: boolean;
  readonly answerSeen: boolean;
}

/** `createdAt` is undefined when the thread was first seen through one of its sessions (created before this process). */
export interface ThreadEntry {
  readonly createdAt: Date | undefined;
  readonly predicted: boolean;
}

/** `ordinal` is the learner's session index (1 = first session). `lastSeq` makes replays of a session event no-ops. */
export interface SessionEntry {
  readonly learnerKey: string;
  readonly threadId: string;
  readonly ordinal: number;
  readonly lastSeq: number;
  readonly predicted: boolean;
  readonly activated: boolean;
}

export type FunnelWrite =
  | { readonly table: "learners"; readonly key: string; readonly entry: LearnerEntry }
  | { readonly table: "threads"; readonly key: string; readonly entry: ThreadEntry }
  | { readonly table: "sessions"; readonly key: string; readonly entry: SessionEntry };

export interface FunnelState {
  readonly learners: ReadonlyMap<string, LearnerEntry>;
  readonly threads: ReadonlyMap<string, ThreadEntry>;
  readonly sessions: ReadonlyMap<string, SessionEntry>;
}

/** The reducer's answer: state writes for the observer to apply, and metrics to emit. */
export interface FunnelTransition {
  readonly writes: readonly FunnelWrite[];
  readonly metrics: readonly FunnelMetric[];
}

/** Calendar day in UTC, `YYYY-MM-DD`. Lexicographic order is chronological order. */
export function dayOf(at: Date): string {
  return at.toISOString().slice(0, 10);
}
