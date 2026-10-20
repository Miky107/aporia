import type { ExecMeta } from "../domain/exec";

export interface GradeResult {
  readonly pass: boolean;
  /** Fraction of the individual checks that passed, in [0, 1]. */
  readonly score: number;
  readonly details: string;
  /** Stable rule ids behind a failure (for example `leak.numeric`, `COMPOSE_BAD_REF`); empty on success. */
  readonly ruleIds?: readonly string[];
}

/** What a grader may know about the case besides the output. Never sent to the model. */
export interface GradeContext {
  /** Ground truth written by the case author (`oracle:` in the YAML). */
  readonly oracle?: Readonly<Record<string, unknown>>;
  /** Execution measurements; absent for outputs that were never executed (L0, golden turns). */
  readonly meta?: ExecMeta;
  /** The case input, for graders that compare the output with what was asked. */
  readonly input?: Readonly<Record<string, unknown>>;
  /** The case tags (`policy:first_session`, `lang:en`, ...). */
  readonly tags?: readonly string[];
}

/** A pure grader: compares the expectation from the case with the actual output. */
export type Grader = (expected: unknown, actual: unknown, context?: GradeContext) => GradeResult;
