import type { Interpretation, SceneSpec, Utterance } from "@aporia/core/generated";
import type { EngineMove, Move, ThreadState } from "../domain/types.js";
import { stancePolicy } from "../stance/stance.js";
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
  /** Consecutive turns in which the learner offered no idea of their own (interpretation.notKnowing). */
  readonly gapStreak: number;
  readonly truthHidden: boolean;
  /** The learner asked for a figure: the plan must carry a scene. Without an anchor a figure is optional (ADR-035; teach may be text-only). */
  readonly sceneRequired?: boolean;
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
  readonly gapStreak: number;
  readonly ladderRung: number;
  readonly clarified: boolean;
}

const RESPONDING: ReadonlySet<string> = new Set(["prediction", "justification"]);
const STUCK_STEP: Readonly<Record<string, (n: number) => number>> = {
  mismatch: (n) => n + 1,
  match: () => 0,
};
const nextStuck = (current: number, verifier: string): number =>
  STUCK_STEP[verifier]?.(current) ?? current;

/**
 * Help pressure: failed attempts plus, once, either the explicit hint request or the run of turns in which the learner
 * offered no idea. Each further turn of not-knowing is one more rung, so the help escalates instead of repeating.
 */
function ladderOf(stuckCounter: number, gapStreak: number, intent: string): number {
  const hint = intent === "request_hint" ? 1 : 0;
  return Math.min(stuckCounter + Math.max(gapStreak, hint), MAX_RUNG);
}

/** Consecutive turns in which the learner offered no idea of their own; any other turn resets the run. */
function streakOf(i: Interpretation, state: ThreadState): number {
  return i.notKnowing === true ? (state.gapStreak ?? 0) + 1 : 0;
}

function factsOf(input: DecideInput): Facts {
  const { interpretation: i, state, anchorSpec } = input;
  const question = anchorSpec?.question ?? null;
  const pending = state.pendingQuestion && question !== null;
  const isPrediction = i.intent === "prediction";
  const truth = pending && anchorSpec ? computeTruth(anchorSpec) : undefined;
  const verifier = truth && isPrediction ? compareWithTruth(truth, i.prediction) : "unknown";
  const stuckCounter = nextStuck(state.stuckCounter, verifier);
  const gapStreak = streakOf(i, state);
  return {
    verifier,
    truth,
    pending,
    hasResponse: state.hasResponse || RESPONDING.has(i.intent),
    stuckCounter,
    gapStreak,
    ladderRung: ladderOf(stuckCounter, gapStreak, i.intent),
    clarified: false,
  };
}

const isPlannerMove = (m: EngineMove): m is Move => m !== "explain" && m !== "clarify";
/** Requests that send the turn to the mechanism explanation. "simpler" is not one: it asks for a smaller case, which the plan gives. */
const EXPLAINING: ReadonlySet<string> = new Set(["explanation", "example"]);
/** Readings whose doubt changes what the verifier concludes; only these are reflected back instead of acted on. */
const ASSESSED: ReadonlySet<string> = new Set(["prediction", "justification", "correction"]);

function requestOf(i: Interpretation): { figure: boolean; explains: boolean; any: boolean } {
  const request = i.request ?? "none";
  return {
    figure: request === "figure",
    explains: EXPLAINING.has(request),
    any: request !== "none",
  };
}

export function scopeOf(input: DecideInput, facts: Facts): Record<string, unknown> {
  const { interpretation: i, state } = input;
  const stance = stancePolicy(state.mode);
  return {
    thread: { mode: state.mode },
    stance: {
      predictFirst: stance.predictFirst,
      orientFirst: stance.orientFirst,
      hiddenAnswer: stance.hiddenAnswer,
    },
    learner: { autonomy: state.learner.autonomy },
    activity: { hasResponse: facts.hasResponse },
    ladderRung: facts.ladderRung,
    safety: SAFETY_INTENTS.has(i.intent),
    question: { pending: facts.pending },
    interpretation: { isPrediction: i.intent === "prediction" },
    previous: { move: state.previousMove },
    moment: { active: input.anchorSpec !== undefined },
    request: requestOf(i),
  };
}

const REQUESTED: readonly EngineMove[] = ["teach", "answer", "answer_briefly", "explain"];

/**
 * A missing prerequisite or an explicit request widens what the intent alone allows: teaching is always on the table.
 * The thread stance widens and forbids its own moves (ADR-035); a safety reading keeps only its own.
 */
function baseMoves(input: DecideInput, reading: "accept" | "reflect"): readonly EngineMove[] {
  const i = input.interpretation;
  if (reading === "reflect" && ASSESSED.has(i.intent)) return ["reflect_back"];
  const base = INTENT_MOVES[i.intent];
  if (SAFETY_INTENTS.has(i.intent)) return base;
  const stance = stancePolicy(input.state.mode);
  const requested = i.missingTerm !== undefined || requestOf(i).any ? REQUESTED : [];
  const widened = [...base, ...requested, ...(stance.widen as readonly EngineMove[])];
  return [...new Set(widened)].filter((m) => !stance.forbid.includes(m));
}

/** A pending question hides its answer until the prediction, and only in a stance where there is one to hide. */
const hidesTruth = (input: DecideInput, facts: Facts): boolean =>
  facts.pending &&
  input.interpretation.intent !== "prediction" &&
  stancePolicy(input.state.mode).hiddenAnswer;

function wantsExplanation(input: DecideInput, facts: Facts, moves: readonly EngineMove[]): boolean {
  if (!moves.includes("explain") || input.anchorSpec === undefined) return false;
  return facts.ladderRung >= MAX_RUNG || requestOf(input.interpretation).explains;
}

/**
 * Pure code: given the reading, the thread state and the verifier, fixes what the planner may do.
 * No model call happens here (R-07 §3.2 `decide`).
 */
export function decide(input: DecideInput): Decision {
  const facts = factsOf(input);
  const confidence = adjustedConfidence(input.interpretation, input.utterance);
  const reading = readingOf(
    confidence,
    input.interpretation.needsClarification,
    input.state.clarifications,
  );
  if (reading === "clarify")
    return {
      kind: "clarify",
      hint: input.interpretation.clarificationHint,
      facts: { ...facts, clarified: true },
    };
  const { moves } = filterMoves(baseMoves(input, reading), scopeOf(input, facts));
  const constraints = {
    ladderRung: facts.ladderRung,
    stuckCounter: facts.stuckCounter,
    gapStreak: facts.gapStreak,
    truthHidden: hidesTruth(input, facts),
  };
  if (wantsExplanation(input, facts, moves))
    return { kind: "explain", facts, constraints: { ...constraints, allowedMoves: ["hint"] } };
  const planned = moves.filter(isPlannerMove);
  const allowed: readonly Move[] = planned.length > 0 ? planned : ["reflect_back"];
  const sceneRequired = requestOf(input.interpretation).figure;
  return {
    kind: "plan",
    facts,
    constraints: { ...constraints, allowedMoves: allowed, sceneRequired },
  };
}
