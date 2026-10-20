import { daysBetween } from "../mastery/retention.js";
import { boundedChain } from "./chain.js";
import { EXCERPT_CLOSURE_DEPTH, type PrereqState } from "./types.js";

// R-10 section 3.4 / SPEC-05.
export const STUCK_THRESHOLD = 2;
export const FAILED_ESTIMATE = 0.5;
export const TENSION_WINDOW_DAYS = 7;

export interface Stuck {
  readonly knId: string;
  readonly minimalFailedPrereq: string | null;
}

function failed(state: PrereqState, now: Date): boolean {
  const recentTension =
    state.recentTension >= 0.5 && state.touchedAt !== null && daysBetween(state.touchedAt, now) <= TENSION_WINDOW_DAYS;
  return state.estimate < FAILED_ESTIMATE || recentTension;
}

// First ancestor by ascending depth that failed: estimate < 0.5 or a tension in the last 7 days.
export function minimalFailedPrereq(states: readonly PrereqState[], now: Date): string | null {
  const byId = new Map(states.map((state) => [state.knId, state]));
  const ordered = boundedChain(states, states.length, EXCERPT_CLOSURE_DEPTH);
  const hit = ordered.find((entry) => {
    const state = byId.get(entry.knId);
    return state !== undefined && failed(state, now);
  });
  return hit?.knId ?? null;
}

// Null until the learner has been stuck on the concept at least twice.
export function detectStuck(knId: string, stuckCounter: number, states: readonly PrereqState[], now: Date): Stuck | null {
  return stuckCounter >= STUCK_THRESHOLD ? { knId, minimalFailedPrereq: minimalFailedPrereq(states, now) } : null;
}
