export const OPS = [">=", "<=", "==", "within"] as const;
export type Op = (typeof OPS)[number];

/** A comparison bound. `within` accepts |actual - value| <= tolerance. */
export interface Bound {
  readonly op: Op;
  readonly value: number;
  readonly tolerance: number;
}

/** One evaluated threshold of a suite. */
export interface GateCheck {
  readonly metric: string;
  readonly bound: Bound;
  /** Undefined when the metric could not be measured; that fails the check. */
  readonly actual: number | undefined;
  readonly pass: boolean;
  readonly reason: string;
}

export interface GateOutcome {
  readonly suiteId: string;
  readonly pass: boolean;
  /** Cases the suite selected and ran. */
  readonly cases: number;
  readonly checks: readonly GateCheck[];
}
