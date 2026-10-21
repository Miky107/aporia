import type { Certainty, RetentionOutcome } from "../retention/grading.js";
import { gradeFor } from "../retention/grading.js";
import {
  FSRS_GRADE,
  type FsrsCard,
  type FsrsGrade,
  initialCard,
  schedule,
} from "../retention/fsrs.js";

const DAY_MS = 86_400_000;
export const MIN_LEVEL = 1;
export const MAX_LEVEL = 5;
/** First level of a new track: an easy start, raised after each unsupported success. */
export const START_LEVEL = 2;
/** Earlier problems the writer must move away from. */
export const PREVIOUS_MAX = 3;
/** Attempt outcomes kept on the track (no answer text). */
export const HISTORY_MAX = 12;

export type ChallengeStage = "solve" | "transfer";
export type ChallengeSupport = "independent" | "stepped";
export type ChallengeKind = "solve" | "transfer" | "justify";
export type ChallengeFrame = "problem" | "design_constraint" | "test_design" | "fault_diagnosis";
export type ChallengeVerifier = "engine" | "rubric";

/**
 * The private answer key: what a correct final result is, resolved by the engine when the problem is written. It stays
 * on the server; `criteria` are the lookFor indexes a matching result with its work shown settles.
 */
export type ChallengeCheck =
  | {
      readonly kind: "numeric" | "vector";
      readonly values: readonly number[];
      readonly tolerance: number;
      readonly criteria: readonly number[];
    }
  | {
      readonly kind: "exact";
      readonly accept: readonly string[];
      readonly criteria: readonly number[];
    };

/** The prepared problem. Only `problem` is ever shown; the criteria, the computed answer and the answer key stay on the server. */
export interface ChallengeSpec {
  readonly kind: ChallengeKind;
  readonly frame: ChallengeFrame;
  readonly level: number;
  readonly support: ChallengeSupport;
  readonly problem: string;
  readonly lookFor: readonly string[];
  /** The engine-computed answer of a numeric problem (ADR-035 §7), or null when the answer is not a number. */
  readonly answer: {
    readonly expr: string;
    readonly value: number;
    readonly unit: string | null;
  } | null;
  /** The answer key the person's final result is compared with, or null when the problem has no checkable result. */
  readonly check: ChallengeCheck | null;
  readonly setting: string;
  /** Hash of the problem text, so a repeated attempt at the same problem is not counted twice. */
  readonly itemHash: string;
}

/** One attempt as the scheduler remembers it. Never carries the answer text. */
export interface AttemptRecord {
  readonly at: string;
  readonly kind: ChallengeKind;
  readonly outcome: RetentionOutcome;
  readonly helpLevel: number;
  readonly verifier: ChallengeVerifier;
  readonly level: number;
  readonly support: ChallengeSupport;
  readonly itemHash: string;
}

/** One challenge track per (owner, concept): the schedule, the difficulty, the support and the current problem. */
export interface ChallengeTrack {
  readonly id: string;
  readonly ownerId: string;
  readonly threadId: string;
  readonly conceptKey: string;
  readonly conceptLabel: string;
  /** Public id of the worked moment the concept came from, or null for a concept known only from coverage. */
  readonly momentId: string | null;
  readonly stage: ChallengeStage;
  readonly level: number;
  readonly support: ChallengeSupport;
  readonly card: FsrsCard;
  readonly dueAt: Date;
  /** Language of the current problem; null while none is prepared. */
  readonly lang: string | null;
  readonly current: ChallengeSpec | null;
  readonly previous: readonly string[];
  readonly history: readonly AttemptRecord[];
  readonly createdAt: Date;
}

export interface NewChallengeTrack {
  readonly id: string;
  readonly ownerId: string;
  readonly threadId: string;
  readonly conceptKey: string;
  readonly conceptLabel: string;
  readonly momentId: string | null;
  readonly now: Date;
}

/** A new track starts at the solve stage, unscaffolded and easy, due one day later (a later session). */
export function createChallengeTrack(input: NewChallengeTrack): ChallengeTrack {
  return {
    id: input.id,
    ownerId: input.ownerId,
    threadId: input.threadId,
    conceptKey: input.conceptKey,
    conceptLabel: input.conceptLabel,
    momentId: input.momentId,
    stage: "solve",
    level: START_LEVEL,
    support: "independent",
    card: initialCard(),
    dueAt: new Date(input.now.getTime() + DAY_MS),
    lang: null,
    current: null,
    previous: [],
    history: [],
    createdAt: input.now,
  };
}

export function isPrepared(track: ChallengeTrack): boolean {
  return track.current !== null;
}

/** solve stage: the same idea in a new situation. transfer stage: transfer and find-the-flaw alternate. */
export function kindFor(track: Pick<ChallengeTrack, "stage" | "history">): ChallengeKind {
  if (track.stage === "solve") return "solve";
  const last = track.history.at(-1);
  return last?.kind === "transfer" ? "justify" : "transfer";
}

/** helpLevel of the evidence: 0 when solved without any scaffold, 1 when the problem named its first step. */
export function helpLevelOf(support: ChallengeSupport): number {
  return support === "independent" ? 0 : 1;
}

export interface AttemptResult {
  readonly outcome: RetentionOutcome;
  readonly certainty: Certainty;
  readonly verifier: ChallengeVerifier;
  readonly at: Date;
}

interface NextState {
  readonly stage: ChallengeStage;
  readonly level: number;
  readonly support: ChallengeSupport;
  readonly grade: FsrsGrade | null;
}

const clampLevel = (level: number): number => Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, level));

/**
 * Fading support. A success without help raises the level and moves solve on to transfer; a success with a first
 * step removes the step at the same level (graded Hard at most, it was helped); a partial attempt keeps the level;
 * an attempt that did not land steps back one level and names the first step next time.
 */
function nextState(track: ChallengeTrack, result: AttemptResult): NextState {
  const grade = gradeFor(result.outcome, result.certainty);
  switch (result.outcome) {
    case "full":
      if (track.support === "stepped") {
        return {
          stage: track.stage,
          level: track.level,
          support: "independent",
          grade: FSRS_GRADE.hard,
        };
      }
      return {
        stage: "transfer",
        level: clampLevel(track.level + 1),
        support: "independent",
        grade,
      };
    case "partial":
      return { stage: track.stage, level: track.level, support: track.support, grade };
    case "none":
      return {
        stage: track.stage,
        level: clampLevel(track.level - 1),
        support: "stepped",
        grade: FSRS_GRADE.again,
      };
    case "unclear":
      return { stage: track.stage, level: track.level, support: track.support, grade: null };
  }
}

function recordOf(spec: ChallengeSpec, result: AttemptResult): AttemptRecord {
  return {
    at: result.at.toISOString(),
    kind: spec.kind,
    outcome: result.outcome,
    helpLevel: helpLevelOf(spec.support),
    verifier: result.verifier,
    level: spec.level,
    support: spec.support,
    itemHash: spec.itemHash,
  };
}

/**
 * Applies one attempt. An unclear attempt changes nothing: the same problem stays due and the reply asks one question.
 * Any other attempt reschedules the track, retires the problem into `previous` and clears it, so the next one is
 * written for the new level and support.
 */
export function afterAttempt(track: ChallengeTrack, result: AttemptResult): ChallengeTrack {
  const spec = track.current;
  if (spec === null || result.outcome === "unclear") return track;
  const next = nextState(track, result);
  const scheduled = schedule(track.card, next.grade ?? FSRS_GRADE.hard, result.at);
  return {
    ...track,
    stage: next.stage,
    level: next.level,
    support: next.support,
    card: scheduled.card,
    dueAt: scheduled.dueAt,
    lang: null,
    current: null,
    previous: [...track.previous, spec.problem].slice(-PREVIOUS_MAX),
    history: [...track.history, recordOf(spec, result)].slice(-HISTORY_MAX),
  };
}

/** The attempt record a stuck or failed attempt leaves; the guided offer reads it. */
export function lastAttempt(track: ChallengeTrack): AttemptRecord | null {
  return track.history.at(-1) ?? null;
}
