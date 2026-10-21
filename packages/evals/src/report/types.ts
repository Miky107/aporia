import type { ExecMeta } from "../domain/exec";
import type { GateOutcome } from "../gates/types";

export type Level = "l0" | "l1" | "l2" | "simulate";

/** One grader's verdict inside a case result. */
export interface GraderOutcome {
  readonly id: string;
  readonly pass: boolean;
  readonly score: number;
  readonly ruleIds?: readonly string[];
}

/** Scene facets observed in one output; the suite aggregator turns them into diversity metrics. */
export interface Facets {
  readonly primitives: readonly string[];
  readonly interactions: readonly string[];
}

/** Outcome of one check (a primitive example, an eval case, a golden-session turn). */
export interface CheckResult {
  readonly id: string;
  readonly pass: boolean;
  /** Fraction of sub-checks that passed, in [0, 1]. */
  readonly score: number;
  readonly details: string;
  readonly task?: string;
  readonly tags?: readonly string[];
  /** Per-grader outcomes (L1 and L2). */
  readonly graders?: readonly GraderOutcome[];
  /** Rule ids that fired (validateScene, guardrails, checks). */
  readonly ruleIds?: readonly string[];
  /** `expect` keys the case asserts; used by per-key metrics such as `intent`. */
  readonly expectKeys?: readonly string[];
  /** Top-level boolean fields of the output, for rate metrics such as `needsClarification`. */
  readonly observed?: Readonly<Record<string, boolean>>;
  /** The move the tutor chose on each turn of a simulated session, in order. */
  readonly moves?: readonly string[];
  readonly meta?: ExecMeta;
  readonly facets?: Facets;
}

export interface RunReport {
  readonly level: Level;
  readonly results: readonly CheckResult[];
  /** Informational lines, e.g. why a level ran nothing. They do not affect the gate. */
  readonly notes: readonly string[];
  /** Per-suite gate outcomes when the level evaluates suites. */
  readonly gates?: readonly GateOutcome[];
}
