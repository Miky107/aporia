import { CONTEXT_RULES } from "@aporia/core/generated";
import type { ContextEvent, ContextStore, PendingLine, ThreadState } from "../domain/types.js";
import { DEFAULT_LANG } from "../domain/lang.js";
import { initialSnapshot } from "../discovery/snapshot.js";
import { DEFAULT_MODE, type StanceMemory } from "../stance/stance.js";

export const EMPTY_THREAD = (threadId: string): ThreadState => ({
  threadId,
  mode: DEFAULT_MODE,
  domain: "general",
  lang: DEFAULT_LANG,
  recent: [],
  turnCount: 0,
  turnsSinceSummary: 0,
  learner: { autonomy: "guided", level: "unknown", excerpt: "" },
  ladderRung: 0,
  stuckCounter: 0,
  gapStreak: 0,
  clarifications: 0,
  hasResponse: false,
  pendingQuestion: false,
  recentEventIds: [],
  unsummarized: [],
});

/** Lines kept for the summary: the turns the summary job is due to read, plus one turn of slack. */
const UNSUMMARIZED_MAX = CONTEXT_RULES.summarizeEveryTurns * 2 + 2;

/** The turn's engine snapshot, and the stance it settled on as the thread mode. */
const engineAfter = (state: ThreadState, e: Extract<ContextEvent, { kind: "turn" }>) => ({
  mode: e.engine?.stance?.mode ?? state.mode,
  engine: e.engine ?? state.engine,
});

const turnLines = (e: Extract<ContextEvent, { kind: "turn" }>): PendingLine[] => [
  { role: "learner", text: e.learnerText, turnId: e.turnId },
  ...(e.tutorText === "" ? [] : [{ role: "tutor" as const, text: e.tutorText, turnId: e.turnId }]),
];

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
    unsummarized: [...(state.unsummarized ?? []), ...turnLines(e)].slice(-UNSUMMARIZED_MAX),
    turnCount: state.turnCount + 1,
    turnsSinceSummary: state.turnsSinceSummary + 1,
    previousMove: e.move === "none" ? state.previousMove : e.move,
    previousInterpretation: e.interpretation ?? state.previousInterpretation,
    activeMomentId: e.activeMomentId ?? state.activeMomentId,
    hasResponse: e.hasResponse,
    pendingQuestion: e.pendingQuestion,
    ladderRung: e.ladderRung,
    stuckCounter: e.stuckCounter,
    gapStreak: e.gapStreak ?? state.gapStreak,
    clarifications: e.clarified ? state.clarifications + 1 : 0,
    ...engineAfter(state, e),
    epistemicType: e.epistemicType ?? state.epistemicType,
    recentEventIds: [...state.recentEventIds, e.turnId].slice(-CONTEXT_RULES.recentTurns),
  };
}

/** A chosen stance moves the thread mode now and rides in the engine snapshot so the next turn starts from it. */
const applyStance = (state: ThreadState, stance: StanceMemory): ThreadState => ({
  ...state,
  mode: stance.mode,
  engine: { ...(state.engine ?? initialSnapshot()), stance },
});

/** Pure reducer shared by the in-memory store and by future db projections. */
export function reduceContext(state: ThreadState, e: ContextEvent): ThreadState {
  switch (e.kind) {
    case "turn":
      return applyTurn(state, e);
    case "summary":
      return { ...state, summary: e.summary, turnsSinceSummary: 0, unsummarized: [] };
    case "learner":
      return { ...state, learner: { ...state.learner, ...e.learner } };
    case "stance":
      return applyStance(state, e.stance);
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
