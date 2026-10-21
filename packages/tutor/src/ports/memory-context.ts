import { CONTEXT_RULES } from "@aporia/core/generated";
import type { ContextEvent, ContextStore, ThreadState } from "../domain/types.js";
import { DEFAULT_LANG } from "../domain/lang.js";

export const EMPTY_THREAD = (threadId: string): ThreadState => ({
  threadId,
  mode: "guided",
  domain: "general",
  lang: DEFAULT_LANG,
  recent: [],
  turnCount: 0,
  turnsSinceSummary: 0,
  learner: { autonomy: "guided", level: "unknown", excerpt: "" },
  ladderRung: 0,
  stuckCounter: 0,
  clarifications: 0,
  hasResponse: false,
  pendingQuestion: false,
  recentEventIds: [],
});

function applyTurn(state: ThreadState, e: Extract<ContextEvent, { kind: "turn" }>): ThreadState {
  const lines = [
    ...state.recent,
    { role: "learner" as const, text: e.learnerText },
    ...(e.tutorText === "" ? [] : [{ role: "tutor" as const, text: e.tutorText }]),
  ];
  return {
    ...state,
    lang: e.lang ?? state.lang,
    recent: lines.slice(-CONTEXT_RULES.recentTurns),
    turnCount: state.turnCount + 1,
    turnsSinceSummary: state.turnsSinceSummary + 1,
    previousMove: e.move === "none" ? state.previousMove : e.move,
    previousInterpretation: e.interpretation ?? state.previousInterpretation,
    activeMomentId: e.activeMomentId ?? state.activeMomentId,
    hasResponse: e.hasResponse,
    pendingQuestion: e.pendingQuestion,
    ladderRung: e.ladderRung,
    stuckCounter: e.stuckCounter,
    clarifications: e.clarified ? state.clarifications + 1 : 0,
    engine: e.engine ?? state.engine,
    epistemicType: e.epistemicType ?? state.epistemicType,
    recentEventIds: [...state.recentEventIds, e.turnId].slice(-CONTEXT_RULES.recentTurns),
  };
}

/** Pure reducer shared by the in-memory store and by future db projections. */
export function reduceContext(state: ThreadState, e: ContextEvent): ThreadState {
  switch (e.kind) {
    case "turn":
      return applyTurn(state, e);
    case "summary":
      return { ...state, summary: e.summary, turnsSinceSummary: 0 };
    case "learner":
      return { ...state, learner: { ...state.learner, ...e.learner } };
  }
}

export interface MemoryContextStore extends ContextStore {
  seed(state: ThreadState): void;
}

/** O(1) per event: the projection is updated on write, never rebuilt from the log. */
export function createMemoryContextStore(): MemoryContextStore {
  const states = new Map<string, ThreadState>();
  const read = (id: string): ThreadState => states.get(id) ?? EMPTY_THREAD(id);
  return {
    seed: (state) => {
      states.set(state.threadId, state);
    },
    load: (id) => Promise.resolve(read(id)),
    record: (id, event) => {
      const next = reduceContext(read(id), event);
      states.set(id, next);
      return Promise.resolve(next);
    },
  };
}
