import type { SceneSpec } from "../contracts.js";
import type { EvalLimits, ExprErrorCode } from "../expression/index.js";

export type StructuralKind = "acyclic" | "connected" | "spans_all_tokens" | "ordered";
export type CheckKind = "point" | "invariant" | "structural";

type ModelCheck = NonNullable<SceneSpec["model"]["checks"]>[number];

/** A contract check, including the structural form from R-05 §3 (`{structure: "acyclic"}`). */
export type CheckSpec = ModelCheck;

export type CheckableModel = Omit<SceneSpec["model"], "checks"> & { readonly checks: readonly CheckSpec[] };

export interface CheckResult {
  /** Position in `model.checks`; structural checks added through options continue after it. */
  readonly index: number;
  readonly kind: CheckKind;
  readonly ok: boolean;
  readonly message: string;
  /** Present when evaluation failed with an expression error. */
  readonly errorCode?: ExprErrorCode;
}

export interface CheckOptions {
  /** Names that call the model as a function inside invariants (curve ids). Default: `f`, `model`. */
  readonly aliases?: readonly string[];
  /** Extra structural checks to run on `model.data`, e.g. a primitive's `structuralChecks`. */
  readonly structural?: readonly StructuralKind[];
  /** Evaluator limits for check expressions. Default: `CHECK_LIMITS`. */
  readonly limits?: EvalLimits;
}

/**
 * Checks verify a model at compose time, not per frame: nested numeric methods (an integral inside a
 * Riemann sum) legitimately cost far more than the 2 ms render budget. The deterministic step budget
 * is the bound that matters here; the clock is a generous safety net so that a loaded machine never
 * changes a verdict.
 */
export const CHECK_LIMITS: EvalLimits = { maxEvalMs: 250 };

export const DEFAULT_TOLERANCE = 1e-6;
export const DEFAULT_ALIASES: readonly string[] = ["f", "model"];
export const MODEL_VARIABLE = "x";
