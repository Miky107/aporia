import { STANCE_POLICY, STANCE_RULES } from "@aporia/core/generated";
import { z } from "zod";

/** A thread stance (ADR-001, ADR-035); the names are the keys of `stances` in contracts/policies.yaml. */
export type ThreadMode = keyof typeof STANCE_POLICY;
export const THREAD_MODES = Object.keys(STANCE_POLICY) as ThreadMode[];
/** The stance a thread holds before any reading: a placeholder the first confident reading replaces. */
export const DEFAULT_MODE: ThreadMode = "learn";

/** pending: no reading yet; inferred: the readings set it; person: the person chose it and inference keeps it. */
export type StanceSource = "pending" | "inferred" | "person";

/** What survives between turns so the stance does not flap: the current stance and a challenger building up evidence. */
export interface StanceMemory {
  readonly mode: ThreadMode;
  readonly source: StanceSource;
  /** Confidence of the reading that set an inferred stance. */
  readonly confidence?: number | undefined;
  /** A different stance read on consecutive turns at or above `switchAt`, and how many turns in a row. */
  readonly candidate?: ThreadMode | undefined;
  readonly streak: number;
}

/** One turn's reading of the stance (interpretation.stance). */
export interface StanceReading {
  readonly mode: ThreadMode;
  readonly confidence: number;
}

const ModeSchema = z.enum(THREAD_MODES as [ThreadMode, ...ThreadMode[]]);

export const StanceMemorySchema = z.object({
  mode: ModeSchema,
  source: z.enum(["pending", "inferred", "person"]),
  confidence: z.number().min(0).max(1).optional(),
  candidate: ModeSchema.optional(),
  streak: z.number().int().nonnegative(),
});

export const isThreadMode = (value: unknown): value is ThreadMode =>
  typeof value === "string" && (THREAD_MODES as readonly string[]).includes(value);

export const modeOf = (value: unknown): ThreadMode => (isThreadMode(value) ? value : DEFAULT_MODE);

/** A thread with no stance memory yet starts from its stored mode, waiting for the first reading. */
export const pendingStance = (mode: unknown): StanceMemory => ({
  mode: modeOf(mode),
  source: "pending",
  streak: 0,
});

/** The person's choice, kept until they change it again; `auto` hands the stance back to inference from where it stands. */
export function chosenStance(prior: StanceMemory, choice: ThreadMode | "auto"): StanceMemory {
  if (choice === "auto") return { mode: prior.mode, source: "inferred", streak: 0 };
  return { mode: choice, source: "person", streak: 0 };
}

const adopt = (reading: StanceReading): StanceMemory => ({
  mode: reading.mode,
  source: "inferred",
  confidence: reading.confidence,
  streak: 0,
});

/** An inferred stance moves only on strong evidence: one reading at `switchNowAt`, or `switchAfter` in a row at `switchAt`. */
function challenge(prior: StanceMemory, reading: StanceReading): StanceMemory {
  const settled = {
    mode: prior.mode,
    source: prior.source,
    confidence: prior.confidence,
    streak: 0,
  };
  if (reading.mode === prior.mode || reading.confidence < STANCE_RULES.switchAt) return settled;
  if (reading.confidence >= STANCE_RULES.switchNowAt) return adopt(reading);
  const streak = prior.candidate === reading.mode ? prior.streak + 1 : 1;
  return streak >= STANCE_RULES.switchAfter
    ? adopt(reading)
    : { ...settled, candidate: reading.mode, streak };
}

/**
 * Pure: this turn's stance from the one the thread holds and the reading (ADR-035). The person's choice always stands;
 * a new thread adopts the first reading at `adoptAt`; an inferred stance switches with hysteresis. A turn that reads no
 * stance leaves everything as it was, so it neither builds nor breaks a challenger's run.
 */
export function nextStance(prior: StanceMemory, reading: StanceReading | undefined): StanceMemory {
  if (prior.source === "person" || reading === undefined) return prior;
  if (prior.source === "pending")
    return reading.confidence >= STANCE_RULES.adoptAt ? adopt(reading) : prior;
  return challenge(prior, reading);
}

/** The stance changed in a way the person should see: a new stance, or the first reading of a new thread. */
export const stanceChanged = (prior: StanceMemory, next: StanceMemory): boolean =>
  prior.mode !== next.mode || (prior.source !== next.source && next.source !== "pending");

/** What one stance changes in the engine (contracts/policies.yaml `stances`). */
export interface StancePolicy {
  readonly predictFirst: boolean;
  readonly orientFirst: boolean;
  readonly hiddenAnswer: boolean;
  readonly widen: readonly string[];
  readonly forbid: readonly string[];
  /** Per discovery state, the moves the stance admits in place of the state's own list. */
  readonly admit?: Readonly<Record<string, readonly string[]>>;
}

const POLICIES: Readonly<Record<ThreadMode, StancePolicy>> = STANCE_POLICY;

/** An unknown mode reads as the default stance. */
export const stancePolicy = (mode: unknown): StancePolicy => POLICIES[modeOf(mode)];
