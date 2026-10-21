import type { ModelRequest } from "@aporia/model-runtime";
import {
  createScriptedProvider,
  errorOf,
  failAttempt,
  jsonAttempt,
  usage,
  type AttemptScript,
  type ScriptedProvider,
  type VirtualClock,
} from "@aporia/model-runtime/testing";
import type { LearnerAct } from "./phrases";
import { MOVE_PHRASES, STRATEGY_OF } from "./phrases";
import type { Language } from "./persona";

/** What the learner just did, which the scripted replies answer. Set by the session before each turn. */
export interface TurnCue {
  readonly act: LearnerAct;
  readonly lang: Language;
  /** The learner's utterance, quoted as the prediction span. */
  readonly text: string;
  readonly turn: number;
}

export interface ScriptedModel {
  readonly provider: ScriptedProvider;
  cue(cue: TurnCue): void;
}

/** Preferred moves per learner act, most wanted first; the planner's allowed set decides which one is available. */
const PREFERENCE: Readonly<Record<LearnerAct, readonly string[]>> = {
  start: ["elicit_prediction", "teach", "reflect_back"],
  ask: ["teach", "answer", "answer_briefly", "elicit_prediction"],
  ask_answer: ["answer", "answer_briefly", "teach"],
  predict: ["press_consequence", "contrast", "answer_briefly"],
  misconception: ["contrast", "press_consequence", "answer_briefly"],
  justify: ["note_on_work", "reflect_back", "answer_briefly", "teach"],
};

/** Engine-only or scene-bearing moves the scripted planner never picks: it has no scene to offer. */
const NEVER_PICKED: ReadonlySet<string> = new Set(["shift_scene", "close", "explain", "clarify"]);
const FRAGMENT = 64;

const taskOf = (req: ModelRequest): string =>
  req.output.kind === "json" ? req.output.name.replace(/^emit_/, "") : "text";

/** The move names the plan.turn output schema allows this turn (its `move` enum is narrowed per turn). */
export function allowedMovesOf(req: ModelRequest): readonly string[] {
  if (req.output.kind !== "json") return [];
  const values = (req.output.schema as { properties?: { move?: { enum?: unknown } } }).properties
    ?.move?.enum;
  return Array.isArray(values)
    ? values.filter((value): value is string => typeof value === "string")
    : [];
}

/** The first preferred move the planner allows; otherwise any allowed move outside NEVER_PICKED. */
export function pickMove(allowed: readonly string[], act: LearnerAct): string {
  const preferred = PREFERENCE[act].find((move) => allowed.includes(move));
  const fallback = allowed.find((move) => !NEVER_PICKED.has(move));
  return preferred ?? fallback ?? allowed[0] ?? "reflect_back";
}

/** A short learner-facing reply for the move, in the learner's language; rotates with the turn index. */
export function sayOf(move: string, lang: Language, turn: number): string {
  const options = MOVE_PHRASES[move]?.[lang] ?? MOVE_PHRASES["reflect_back"]?.[lang] ?? [];
  return options[turn % Math.max(options.length, 1)] ?? "";
}

function planFor(allowed: readonly string[], cue: TurnCue): Record<string, unknown> {
  const move = pickMove(allowed, cue.act);
  return {
    move,
    strategyId: STRATEGY_OF[move] ?? "explain_briefly",
    representation: "none",
    fit: "the learner's turn is answered in text",
    rationale: `Scripted reply to a ${cue.act} turn; no figure.`,
    scene: null,
    say: sayOf(move, cue.lang, cue.turn),
  };
}

function interpretationFor(cue: TurnCue): Record<string, unknown> {
  const base = {
    confidence: 0.9,
    needsClarification: false,
    request: cue.act === "ask_answer" ? "answer" : "none",
  };
  if (cue.act === "predict" || cue.act === "misconception") {
    return {
      ...base,
      intent: "prediction",
      prediction: { kind: "direction", value: "up", span: cue.text },
    };
  }
  return { ...base, intent: cue.act === "justify" ? "justification" : "question" };
}

const reply = (json: unknown): AttemptScript =>
  jsonAttempt(JSON.stringify(json), FRAGMENT, usage(120, 60));
const unscripted = (): AttemptScript => failAttempt(errorOf("server"));

/** The scripted answer to one model call. Only the interpretation and the plan are scripted; other tasks fail (the engine degrades). */
function scriptFor(req: ModelRequest, cue: TurnCue | undefined): AttemptScript {
  if (cue === undefined) return unscripted();
  const task = taskOf(req);
  if (task === "interpret_utterance") return reply(interpretationFor(cue));
  if (task === "plan_turn") return reply(planFor(allowedMovesOf(req), cue));
  return unscripted();
}

/** The provider id that `testRegistry()` routes every model to; the scripted provider must answer under it. */
const CATALOG_PROVIDER_ID = "p";

/** A deterministic provider that answers the tutor's interpret and plan calls from the current cue. */
export function createScriptedModel({ clock }: { readonly clock: VirtualClock }): ScriptedModel {
  let current: TurnCue | undefined;
  const provider = createScriptedProvider({
    id: CATALOG_PROVIDER_ID,
    clock,
    script: (_call, req) => scriptFor(req, current),
  });
  return {
    provider,
    cue(next) {
      current = next;
    },
  };
}
