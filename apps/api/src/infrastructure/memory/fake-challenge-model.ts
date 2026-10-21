import {
  ChallengeConceptNamesSchema,
  ChallengeDraftSchema,
  ChallengeInterpretationSchema,
  ChallengeReplySchema,
  type ChallengeDraft,
  type ChallengeInterpretation,
  type ChallengeInterpretInput,
  type ChallengeNameInput,
  type ChallengeReply,
  type ChallengeReplyInput,
  type ChallengeWriteInput,
} from "@aporia/core/generated";
import type { Certainty, RetentionOutcome } from "../../domain/retention/grading.js";
import type { ChallengeModel } from "../../ports/challenges.js";

const SPAN_MAX = 200;

export interface FakeChallengeOptions {
  /** The outcome every attempt is read as. Defaults to "full". */
  readonly outcome?: RetentionOutcome;
  readonly certainty?: Certainty;
  /** Whether the person reads as stuck. Defaults to false. */
  readonly stuck?: boolean;
  /** An engine-checked answer expression for every draft (for example "3*4"), or null for a non-numeric problem. */
  readonly answerExpr?: string | null;
  /** The number every attempt states, or null. */
  readonly statedValue?: number | null;
  /** One answer-key expression per component (for example ["2*3", "4*5"]) for a vector result; the draft then has no single answer. */
  readonly keyExprs?: readonly string[];
  /** The step of the work every attempt is read as getting wrong, or null. */
  readonly step?: string | null;
}

/**
 * Deterministic stand-in for the challenge tasks, for tests and runs without a model. Each output is parsed against
 * its contract schema. The problem text is built from the input only: no domain content is hardcoded.
 */
export function createFakeChallengeModel(options: FakeChallengeOptions = {}): ChallengeModel {
  return {
    nameConcepts: (input) => Promise.resolve(ChallengeConceptNamesSchema.parse(namesOf(input))),
    writeChallenge: (input) => Promise.resolve(ChallengeDraftSchema.parse(draftOf(input, options))),
    interpretChallenge: (input) =>
      Promise.resolve(ChallengeInterpretationSchema.parse(interpretationOf(input, options))),
    replyToChallenge: (input) => Promise.resolve(ChallengeReplySchema.parse(replyOf(input))),
  };
}

/** One concept per figure, named from the thread goal and the figure's place: never the figure title itself. */
function namesOf(input: ChallengeNameInput) {
  const topic = input.goal.trim().split(/\s+/u).slice(0, 4).join(" ") || "concept";
  return {
    concepts: input.moments.map((_, index) => ({
      index,
      label: `${topic} ${String(index + 1)}`.slice(0, 80),
    })),
  };
}

/** The answer key of a draft: the vector the options name, else the engine-checked answer, else none. */
function checkOf(expr: string | null, keyExprs: readonly string[]): ChallengeDraft["check"] {
  if (keyExprs.length > 1)
    return { kind: "vector", values: [...keyExprs], tolerance: null, criteria: [0] };
  if (expr !== null) return { kind: "numeric", values: [expr], tolerance: null, criteria: [0] };
  return { kind: "none", values: [], tolerance: null, criteria: [] };
}

function draftOf(input: ChallengeWriteInput, options: FakeChallengeOptions): ChallengeDraft {
  const keyExprs = options.keyExprs ?? [];
  const expr = keyExprs.length > 1 ? null : (options.answerExpr ?? null);
  const round = input.previous.length + 1;
  const step = input.support === "stepped" ? " Start by naming the quantity that stays fixed." : "";
  return {
    answer:
      expr === null
        ? null
        : {
            claim: {
              id: "k1",
              kind: "computation",
              text: "The asked quantity",
              grounding: { mode: "computed", expr },
            },
            unit: null,
          },
    check: checkOf(expr, keyExprs),
    frame: input.frame,
    kind: input.kind,
    level: input.level,
    lookFor: [`applies ${input.conceptLabel} to the new case`],
    // The problem never repeats the original title or words: the novelty check would reject it.
    problem: `Variant ${String(round)} at level ${String(input.level)}: apply the same idea to a situation you have not met before.${step}`,
    setting: `variant ${String(round)}`,
  };
}

function interpretationOf(
  input: ChallengeInterpretInput,
  options: FakeChallengeOptions,
): ChallengeInterpretation {
  const outcome = options.outcome ?? "full";
  const unclear = outcome === "unclear";
  return {
    certainty: options.certainty ?? "medium",
    clarificationHint: unclear ? "Which step of your reasoning do you mean?" : null,
    criteriaMet: outcome === "full" ? input.lookFor.map((_, index) => index) : [],
    needsClarification: unclear,
    outcome,
    span: unclear || outcome === "none" ? null : input.answer.slice(0, SPAN_MAX),
    step: options.step ?? null,
    stuck: options.stuck ?? false,
    unit: null,
    value: options.statedValue ?? null,
  };
}

function replyOf(input: ChallengeReplyInput): ChallengeReply {
  const move = input.moves[0] ?? "note_on_work";
  if (input.mode === "clarify") {
    return {
      move,
      reply: input.clarificationHint ?? "Which part of your answer carries the idea?",
    };
  }
  const next =
    input.lookNext === null ? "what would change if one condition changed" : input.lookNext;
  const guided = input.offerGuided
    ? " We can also go back over this idea together in its thread."
    : "";
  return { move, reply: `Your attempt is noted. Next, look at ${next}.${guided}` };
}
