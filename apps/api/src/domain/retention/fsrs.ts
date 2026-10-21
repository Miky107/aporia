/**
 * FSRS-5 memory model (open-spaced-repetition). Pure: every instant is passed in, nothing reads the clock and
 * nothing is stored here.
 *
 * OPEN QUESTION (SPEC-08 section 5): the spec describes a fixed review ladder of 3, 7, 21, 60 and 120 days, scaled
 * by (1 - uncertainty) and halved after a tension. This module schedules from stability instead. The two are not
 * reconciled yet; the ladder is not used here and the choice must be settled before the review queue ships.
 *
 * OPEN QUESTION (weights): these are the published FSRS-5 defaults. The weight array named in the implementation
 * brief could not be located in the repository, so it must be confirmed or replaced before scheduling is trusted.
 *
 * Simplification: same-day (short-term) reviews use the long-term formulas, so w17 and w18 are not used.
 */

/** FSRS-5 default parameters w0 to w18. Only w0 to w16 are used by this module. */
export const FSRS_WEIGHTS = [
  0.4072, 1.1829, 3.1262, 15.4722, 7.2102, 0.5316, 1.0651, 0.0234, 1.616, 0.1544, 1.0824, 1.9813,
  0.0953, 0.2975, 2.2042, 0.2407, 2.9466, 0.5034, 0.6567,
] as const;

const W = FSRS_WEIGHTS;

/** Shape of the forgetting curve (FSRS-5). */
export const FSRS_DECAY = -0.5;

/** Chosen so that retrievability is exactly 0.9 after one stability interval. */
export const FSRS_FACTOR = 19 / 81;

/** Target probability of recall at the next review. */
export const REQUEST_RETENTION = 0.9;

export const FSRS_GRADE = { again: 1, hard: 2, good: 3, easy: 4 } as const;
export type FsrsGrade = (typeof FSRS_GRADE)[keyof typeof FSRS_GRADE];

export type CardState = "new" | "learning" | "review" | "relearning";

export interface FsrsCard {
  /** Days for retrievability to fall from 1 to the requested retention. Zero before the first review. */
  readonly stability: number;
  /** From 1 (easy) to 10 (hard). Zero before the first review. */
  readonly difficulty: number;
  readonly state: CardState;
  readonly reps: number;
  readonly lapses: number;
  readonly lastReviewAt: Date | null;
}

export interface ScheduleResult {
  readonly card: FsrsCard;
  readonly dueAt: Date;
}

interface Memory {
  readonly stability: number;
  readonly difficulty: number;
}

const DAY_MS = 86_400_000;
const MIN_DIFFICULTY = 1;
const MAX_DIFFICULTY = 10;
const MIN_STABILITY = 0.01;
const INITIAL_STABILITY: Readonly<Record<FsrsGrade, number>> = {
  1: W[0],
  2: W[1],
  3: W[2],
  4: W[3],
};

export function initialCard(): FsrsCard {
  return { stability: 0, difficulty: 0, state: "new", reps: 0, lapses: 0, lastReviewAt: null };
}

/** Probability of recall at `now`. Zero for a card that has never been reviewed. */
export function retrievability(card: FsrsCard, now: Date): number {
  if (card.lastReviewAt === null || card.stability <= 0) {
    return 0;
  }
  const elapsedDays = Math.max(0, (now.getTime() - card.lastReviewAt.getTime()) / DAY_MS);
  return (1 + (FSRS_FACTOR * elapsedDays) / card.stability) ** FSRS_DECAY;
}

/** Whole days until retrievability falls to `retention`. Never less than one day. */
export function intervalFor(stability: number, retention: number = REQUEST_RETENTION): number {
  const days = (stability / FSRS_FACTOR) * (retention ** (1 / FSRS_DECAY) - 1);
  return Math.max(1, Math.round(days));
}

/** Applies one graded review and returns the new card state with the next due instant. */
export function schedule(card: FsrsCard, grade: FsrsGrade, now: Date): ScheduleResult {
  const memory = nextMemory(card, grade, now);
  const lapsed =
    grade === FSRS_GRADE.again && (card.state === "review" || card.state === "relearning");
  const next: FsrsCard = {
    stability: memory.stability,
    difficulty: memory.difficulty,
    state: nextState(card, grade),
    reps: card.reps + 1,
    lapses: card.lapses + (lapsed ? 1 : 0),
    lastReviewAt: now,
  };
  return { card: next, dueAt: addDays(now, intervalFor(next.stability)) };
}

function nextMemory(card: FsrsCard, grade: FsrsGrade, now: Date): Memory {
  if (card.state === "new") {
    return { stability: INITIAL_STABILITY[grade], difficulty: initialDifficulty(grade) };
  }
  const retrieval = retrievability(card, now);
  const difficulty = nextDifficulty(card.difficulty, grade);
  if (grade === FSRS_GRADE.again) {
    const forgotten = forgetStability(card.difficulty, card.stability, retrieval);
    // A lapse never raises stability.
    return { stability: Math.max(MIN_STABILITY, Math.min(card.stability, forgotten)), difficulty };
  }
  return {
    stability: recallStability(card.difficulty, card.stability, retrieval, grade),
    difficulty,
  };
}

function nextState(card: FsrsCard, grade: FsrsGrade): CardState {
  if (grade !== FSRS_GRADE.again) {
    return "review";
  }
  return card.state === "review" || card.state === "relearning" ? "relearning" : "learning";
}

function clampDifficulty(difficulty: number): number {
  return Math.min(MAX_DIFFICULTY, Math.max(MIN_DIFFICULTY, difficulty));
}

function initialDifficulty(grade: FsrsGrade): number {
  return clampDifficulty(W[4] - Math.exp(W[5] * (grade - 1)) + 1);
}

function nextDifficulty(difficulty: number, grade: FsrsGrade): number {
  const delta = -W[6] * (grade - FSRS_GRADE.good);
  const damped =
    difficulty + (delta * (MAX_DIFFICULTY - difficulty)) / (MAX_DIFFICULTY - MIN_DIFFICULTY);
  // Mean reversion towards the difficulty of a first "easy" review.
  return clampDifficulty(W[7] * initialDifficulty(FSRS_GRADE.easy) + (1 - W[7]) * damped);
}

function recallStability(
  difficulty: number,
  stability: number,
  retrieval: number,
  grade: FsrsGrade,
): number {
  const hardPenalty = grade === FSRS_GRADE.hard ? W[15] : 1;
  const easyBonus = grade === FSRS_GRADE.easy ? W[16] : 1;
  const growth =
    Math.exp(W[8]) *
    (11 - difficulty) *
    stability ** -W[9] *
    (Math.exp(W[10] * (1 - retrieval)) - 1) *
    hardPenalty *
    easyBonus;
  return stability * (growth + 1);
}

function forgetStability(difficulty: number, stability: number, retrieval: number): number {
  return (
    W[11] *
    difficulty ** -W[12] *
    ((stability + 1) ** W[13] - 1) *
    Math.exp(W[14] * (1 - retrieval))
  );
}

function addDays(instant: Date, days: number): Date {
  return new Date(instant.getTime() + days * DAY_MS);
}
