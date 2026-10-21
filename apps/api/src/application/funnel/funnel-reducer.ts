import type { InterpretationMadePayload, SessionEvent } from "@aporia/core/generated";
import {
  dayOf,
  type FunnelMetric,
  type FunnelState,
  type FunnelStep,
  type FunnelTransition,
  type LearnerEntry,
  type SessionEntry,
  type SessionEventSignal,
  type SessionStartedSignal,
  type ThreadCreatedSignal,
  type ThreadEntry,
  type FunnelSignal,
} from "./funnel-model.js";

/** The fields of an interpretation that the funnel reads. */
type Reading = Pick<InterpretationMadePayload, "intent" | "needsClarification">;

/** The entries one event may change, the event time, and the metrics emitted so far. Rules return a new draft. */
interface Draft {
  readonly at: Date;
  readonly learner: LearnerEntry;
  readonly thread: ThreadEntry;
  readonly session: SessionEntry;
  readonly metrics: readonly FunnelMetric[];
}

const NO_TRANSITION: FunnelTransition = { writes: [], metrics: [] };

const NEW_LEARNER: LearnerEntry = {
  sessions: 0,
  threads: 0,
  firstDay: undefined,
  returned: false,
  figureSeen: false,
  answerSeen: false,
};

const NEW_THREAD: ThreadEntry = { createdAt: undefined, predicted: false };

/**
 * Pure: the transition for one signal, given the current state. Replays are no-ops: a thread or session already
 * known is not created again, a session event whose `seq` was already applied is skipped, and each milestone
 * is emitted only when its flag is unset.
 */
export function reduceFunnel(state: FunnelState, signal: FunnelSignal): FunnelTransition {
  switch (signal.kind) {
    case "thread.created":
      return reduceThreadCreated(state, signal);
    case "session.started":
      return reduceSessionStarted(state, signal);
    case "session.event":
      return reduceSessionEvent(state, signal);
  }
}

function step(name: FunnelStep): FunnelMetric {
  return { kind: "step", step: name };
}

function withMetric(draft: Draft, metric: FunnelMetric): Draft {
  return { ...draft, metrics: [...draft.metrics, metric] };
}

function reduceThreadCreated(state: FunnelState, signal: ThreadCreatedSignal): FunnelTransition {
  if (state.threads.has(signal.threadId)) {
    return NO_TRANSITION;
  }
  const learner = state.learners.get(signal.learnerKey) ?? NEW_LEARNER;
  const thread: ThreadEntry = { createdAt: signal.at, predicted: false };
  return {
    writes: [
      { table: "threads", key: signal.threadId, entry: thread },
      {
        table: "learners",
        key: signal.learnerKey,
        entry: { ...learner, threads: learner.threads + 1 },
      },
    ],
    metrics: learner.threads === 0 ? [step("first_goal")] : [],
  };
}

function reduceSessionStarted(state: FunnelState, signal: SessionStartedSignal): FunnelTransition {
  if (state.sessions.has(signal.sessionId)) {
    return NO_TRANSITION;
  }
  const learner = state.learners.get(signal.learnerKey) ?? NEW_LEARNER;
  const day = dayOf(signal.at);
  const returning = learner.firstDay !== undefined && day > learner.firstDay && !learner.returned;
  const nextLearner: LearnerEntry = {
    ...learner,
    sessions: learner.sessions + 1,
    firstDay: learner.firstDay ?? day,
    returned: learner.returned || returning,
  };
  const session: SessionEntry = {
    learnerKey: signal.learnerKey,
    threadId: signal.threadId,
    ordinal: nextLearner.sessions,
    lastSeq: -1,
    predicted: false,
    activated: false,
  };
  return {
    writes: [
      { table: "learners", key: signal.learnerKey, entry: nextLearner },
      { table: "sessions", key: signal.sessionId, entry: session },
    ],
    metrics: returning ? [step("first_return")] : [],
  };
}

function reduceSessionEvent(state: FunnelState, signal: SessionEventSignal): FunnelTransition {
  const session = state.sessions.get(signal.sessionId);
  if (session === undefined) {
    return NO_TRANSITION;
  }
  const draft: Draft = {
    at: signal.at,
    learner: state.learners.get(session.learnerKey) ?? NEW_LEARNER,
    thread: state.threads.get(session.threadId) ?? NEW_THREAD,
    session,
    metrics: [],
  };
  const applied = applyEvent(draft, signal.event);
  if (applied === undefined || applied.seq <= session.lastSeq) {
    return NO_TRANSITION;
  }
  return transitionOf(signal.sessionId, applied.seq, applied.draft);
}

/** Events the funnel reads, with the `seq` used for replay detection. Other events are ignored. */
function applyEvent(
  draft: Draft,
  event: SessionEvent,
): { readonly seq: number; readonly draft: Draft } | undefined {
  switch (event.event) {
    case "moment.created":
      return { seq: event.data.seq, draft: applyMoment(draft) };
    case "turn.completed":
      return { seq: event.data.seq, draft: applyTurn(draft) };
    case "interpretation.made":
      return { seq: event.data.seq, draft: applyInterpretation(draft, event.data) };
    default:
      return undefined;
  }
}

function transitionOf(sessionId: string, seq: number, draft: Draft): FunnelTransition {
  return {
    writes: [
      { table: "learners", key: draft.session.learnerKey, entry: draft.learner },
      { table: "threads", key: draft.session.threadId, entry: draft.thread },
      { table: "sessions", key: sessionId, entry: { ...draft.session, lastSeq: seq } },
    ],
    metrics: draft.metrics,
  };
}

function applyMoment(draft: Draft): Draft {
  if (draft.learner.figureSeen) {
    return draft;
  }
  return withMetric(
    { ...draft, learner: { ...draft.learner, figureSeen: true } },
    step("first_figure_seen"),
  );
}

function applyTurn(draft: Draft): Draft {
  return draft.session.ordinal === 1 ? withMetric(draft, step("session_turn")) : draft;
}

type Rule = (draft: Draft, reading: Reading) => Draft;

const clarificationRule: Rule = (draft, reading) =>
  reading.needsClarification && draft.session.ordinal === 1
    ? withMetric(draft, step("session_clarification"))
    : draft;

const answerRule: Rule = (draft, reading) => {
  const answers = reading.intent === "prediction" || reading.intent === "justification";
  if (!answers || draft.learner.answerSeen) {
    return draft;
  }
  return withMetric(
    { ...draft, learner: { ...draft.learner, answerSeen: true } },
    step("first_answer"),
  );
};

const predictionRule: Rule = (draft, reading) => {
  if (reading.intent !== "prediction" || draft.session.predicted) {
    return draft;
  }
  const predicted: Draft = { ...draft, session: { ...draft.session, predicted: true } };
  if (draft.thread.predicted) {
    return predicted;
  }
  const withThread: Draft = { ...predicted, thread: { ...draft.thread, predicted: true } };
  return draft.thread.createdAt === undefined
    ? withThread
    : withMetric(withThread, timeToFirstPrediction(draft.thread.createdAt, draft.at));
};

const activationRule: Rule = (draft, reading) => {
  const justified =
    reading.intent === "justification" && draft.session.predicted && !draft.session.activated;
  if (!justified || draft.session.ordinal !== 1) {
    return draft;
  }
  return withMetric(
    { ...draft, session: { ...draft.session, activated: true } },
    step("activation"),
  );
};

/** Rules run in order on one draft; prediction and justification are exclusive intents, so the order is safe. */
function applyInterpretation(draft: Draft, reading: Reading): Draft {
  return [clarificationRule, answerRule, predictionRule, activationRule].reduce(
    (current, rule) => rule(current, reading),
    draft,
  );
}

function timeToFirstPrediction(createdAt: Date, at: Date): FunnelMetric {
  return {
    kind: "time_to_first_prediction",
    seconds: Math.max(0, (at.getTime() - createdAt.getTime()) / 1000),
  };
}
