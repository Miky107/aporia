export type Level = "l0" | "l1" | "l2";

/** Outcome of one check (a primitive example, a template, an eval case, a golden-session turn). */
export interface CheckResult {
  readonly id: string;
  readonly pass: boolean;
  /** Fraction of sub-checks that passed, in [0, 1]. */
  readonly score: number;
  readonly details: string;
}

export interface RunReport {
  readonly level: Level;
  readonly results: readonly CheckResult[];
  /** Informational lines, e.g. why a level ran nothing. They do not affect the gate. */
  readonly notes: readonly string[];
}
