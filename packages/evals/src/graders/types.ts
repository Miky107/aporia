export interface GradeResult {
  readonly pass: boolean;
  /** Fraction of the individual checks that passed, in [0, 1]. */
  readonly score: number;
  readonly details: string;
}

/** A pure grader: compares the expectation from the case with the actual output. */
export type Grader = (expected: unknown, actual: unknown) => GradeResult;
