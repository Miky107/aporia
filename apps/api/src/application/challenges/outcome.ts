import type { ChallengeInterpretation } from "@aporia/core/generated";
import type { ResultCheck } from "@aporia/tutor";
import type {
  ChallengeCheck,
  ChallengeSpec,
  ChallengeVerifier,
} from "../../domain/challenge/challenge-track.js";
import type { RetentionOutcome } from "../../domain/retention/grading.js";

/** What the server knows about the final result before it reads the attempt, and whether the attempt shows its work. */
export interface ResultFacts {
  readonly resultCheck: ResultCheck;
  readonly workShown: boolean;
}

/** The outcome that counts for scheduling and evidence, and the criteria it rests on. */
export interface CheckedOutcome {
  readonly outcome: RetentionOutcome;
  readonly verifier: ChallengeVerifier;
  readonly criteriaMet: readonly number[];
}

type Reading = Pick<ChallengeInterpretation, "outcome" | "criteriaMet">;

const RANK: Readonly<Record<RetentionOutcome, number>> = {
  unclear: 0,
  none: 0,
  partial: 1,
  full: 2,
};

const byCount = (met: number, total: number): RetentionOutcome =>
  met === 0 ? "none" : met >= total ? "full" : "partial";
const stronger = (a: RetentionOutcome, b: RetentionOutcome): RetentionOutcome =>
  RANK[a] >= RANK[b] ? a : b;
const withoutFull = (outcome: RetentionOutcome): RetentionOutcome =>
  outcome === "full" ? "partial" : outcome;

/** The right result with its work shown settles the criteria the writer tied to it, whatever the reading made of the arithmetic. */
function matched(spec: ChallengeSpec, key: ChallengeCheck, reading: Reading): CheckedOutcome {
  const met = [...new Set([...reading.criteriaMet, ...key.criteria])]
    .filter((index) => index < spec.lookFor.length)
    .sort((a, b) => a - b);
  const read = reading.outcome === "unclear" ? "none" : reading.outcome;
  return {
    outcome: stronger(byCount(met.length, spec.lookFor.length), read),
    verifier: "engine",
    criteriaMet: met,
  };
}

/** A different result cannot be a full attempt, and the criteria tied to the result are not reached. */
function missed(
  key: ChallengeCheck,
  reading: Reading,
  verifier: ChallengeVerifier,
): CheckedOutcome {
  return {
    outcome: withoutFull(reading.outcome),
    verifier,
    criteriaMet: reading.criteriaMet.filter((index) => !key.criteria.includes(index)),
  };
}

/**
 * The reading of an attempt, held to the answer key (ADR-008: a deterministic verifier over a model's reading). A
 * matching result with its work shown cannot read below the criteria it settles; a different result is never full; a
 * result that could not be read is never full either, except for an exact result, which can only be confirmed.
 */
export function checkedOutcome(
  spec: ChallengeSpec,
  reading: Reading,
  facts: ResultFacts,
): CheckedOutcome {
  const key = spec.check;
  const plain: CheckedOutcome = {
    outcome: reading.outcome,
    verifier: "rubric",
    criteriaMet: reading.criteriaMet,
  };
  if (key === null) return plain;
  if (facts.resultCheck === "matches")
    return facts.workShown ? matched(spec, key, reading) : { ...plain, verifier: "engine" };
  if (facts.resultCheck === "differs") return missed(key, reading, "engine");
  return key.kind === "exact" ? plain : missed(key, reading, "rubric");
}

/** The first criterion the attempt did not meet: what the reply points at next. */
export function lookNextOf(spec: ChallengeSpec, criteriaMet: readonly number[]): string | null {
  return spec.lookFor.find((_, index) => !criteriaMet.includes(index)) ?? null;
}
