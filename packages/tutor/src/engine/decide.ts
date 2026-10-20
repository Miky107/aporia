import type { Interpretation, SceneSpec, Utterance } from "@aporia/core/generated";
import type { EngineMove, Move, ThreadState } from "../domain/types.js";
import { INTENT_MOVES, filterMoves } from "./moves.js";
import { compareWithTruth, computeTruth, type Truth } from "./probe.js";
import { adjustedConfidence, readingOf } from "./thresholds.js";

const MAX_RUNG = 4;
const SAFETY_INTENTS: ReadonlySet<string> = new Set(["safety_concern", "unsafe"]);

export interface DecideInput {
  readonly interpretation: Interpretation;
  readonly utterance: Utterance;
  readonly state: ThreadState;
  /** Spec of the moment the learner is looking at, if any. */
  readonly anchorSpec?: SceneSpec | undefined;
}

export interface Constraints {
  readonly allowedMoves: readonly Move[];
  readonly ladderRung: number;
  readonly stuckCounter: number;
  readonly truthHidden: boolean;
}

export type Decision =
  | { readonly kind: "clarify"; readonly hint: string | undefined; readonly facts: Facts }
  | { readonly kind: "explain"; readonly facts: Facts; readonly constraints: Constraints }
  | { readonly kind: "plan"; readonly facts: Facts; readonly constraints: Constraints };

export interface Facts {
  readonly verifier: "match" | "mismatch" | "unknown";
  readonly truth: Truth | undefined;
  readonly pending: boolean;
  readonly hasResponse: boolean;
  readonly stuckCounter: number;
  readonly ladderRung: number;
  readonly clarified: boolean;
}

const RESPONDING: ReadonlySet<string> = new Set(["prediction", "justification"]);
const STUCK_STEP: Readonly<Record<string, (n: number) => number>> = { mismatch: (n) => n + 1, match: () => 0 };
const nextStuck = (current: number, verifier: string): number => STUCK_STEP[verifier]?.(current) ?? current;

function factsOf(input: DecideInput): Facts {
  const { interpretation: i, state, anchorSpec } = input;
  const question = anchorSpec?.question ?? null;
  const pending = state.pendingQuestion && question !== null;
  const isPrediction = i.intent === "prediction";
  const truth = pending && anchorSpec ? computeTruth(anchorSpec) : undefined;
  const verifier = truth && isPrediction ? compareWithTruth(truth, i.prediction) : "unknown";
  const stuckCounter = nextStuck(state.stuckCounter, verifier);
  return {
    verifier,
    truth,
    pending,
    hasResponse: state.hasResponse || RESPONDING.has(i.intent),
    stuckCounter,
    ladderRung: Math.min(stuckCounter + Number(i.intent === "request_hint"), MAX_RUNG),
    clarified: false,
  };
}

const isPlannerMove = (m: EngineMove): m is Move => m !== "explain" && m !== "clarify";

function scopeOf(input: DecideInput, facts: Facts): Record<string, unknown> {
  const { interpretation: i, state } = input;
  return {
    learner: { autonomy: state.learner.autonomy },
    activity: { hasResponse: facts.hasResponse },
    ladderRung: facts.ladderRung,
    safety: SAFETY_INTENTS.has(i.intent),
    question: { pending: facts.pending },
    interpretation: { isPrediction: i.intent === "prediction" },
    previous: { move: state.previousMove },
  };
}

/**
 * Pure code: given the reading, the thread state and the verifier, fixes what the planner may do.
 * No model call happens here (R-07 §3.2 `decide`).
 */
export function decide(input: DecideInput): Decision {
  const facts = factsOf(input);
  const confidence = adjustedConfidence(input.interpretation, input.utterance);
  const reading = readingOf(confidence, input.interpretation.needsClarification, input.state.clarifications);
  if (reading === "clarify") return { kind: "clarify", hint: input.interpretation.clarificationHint, facts: { ...facts, clarified: true } };
  const base = reading === "reflect" ? (["reflect_back"] as const) : INTENT_MOVES[input.interpretation.intent];
  const { moves } = filterMoves(base, scopeOf(input, facts));
  const constraints = { ladderRung: facts.ladderRung, stuckCounter: facts.stuckCounter, truthHidden: facts.pending && input.interpretation.intent !== "prediction" };
  if (facts.ladderRung >= MAX_RUNG && moves.includes("explain")) return { kind: "explain", facts, constraints: { ...constraints, allowedMoves: ["hint"] } };
  const allowed = moves.filter(isPlannerMove);
  return { kind: "plan", facts, constraints: { ...constraints, allowedMoves: allowed.length > 0 ? allowed : ["reflect_back"] } };
}
