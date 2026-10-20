import type { Dim } from "../units.js";

/** Computes the result dimension from argument dimensions; throws unit_mismatch when incompatible. */
export type DimRule = (dims: readonly Dim[]) => Dim;

export interface ScalarFunction {
  readonly kind: "scalar";
  readonly arity: number;
  readonly fn: (...args: number[]) => number;
  readonly dim: DimRule;
}

/**
 * Functions whose first argument is an expression and second a bound variable
 * name, e.g. `integral(x^2, x, 0, 1)`. `rest` holds the remaining arguments
 * evaluated to numbers (an interval argument contributes two numbers).
 * The dim rule receives `[bodyDim, ...restDims]`.
 */
export interface BinderFunction {
  readonly kind: "binder";
  readonly arity: number;
  readonly intervalArg: boolean;
  readonly fn: (body: (v: number) => number, rest: readonly number[]) => number;
  readonly dim: DimRule;
}

export type FunctionDef = ScalarFunction | BinderFunction;
export type FunctionTable = Readonly<Record<string, FunctionDef>>;

export const scalar = (arity: number, fn: ScalarFunction["fn"], dim: DimRule): ScalarFunction => ({
  kind: "scalar", arity, fn, dim,
});

export const binder = (arity: number, fn: BinderFunction["fn"], dim: DimRule, intervalArg = false): BinderFunction => ({
  kind: "binder", arity, fn, dim, intervalArg,
});
