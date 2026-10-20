import { compile, type Scope } from "@aporia/core";

export type ProbeKind = "direction" | "value";
export type Direction = "up" | "down" | "same";
export type Truth = number | Direction;

export interface ProbeSpec {
  readonly expr: string;
  readonly from: Readonly<Record<string, number>>;
  readonly to: Readonly<Record<string, number>>;
  readonly kind: ProbeKind;
}

export type TruthResult = { readonly ok: true; readonly truth: Truth } | { readonly ok: false; readonly reason: string };

export const DIRECTION_TOLERANCE = 1e-9;

/** Variables and `$params` share the same names, so a probe works for `x` as well as `$n`. */
const scopeOf = (values: Readonly<Record<string, number>>): Scope => ({ vars: values, params: values });

/** Sign of `to - from`, `same` within a relative 1e-9 of the larger magnitude. */
export function directionOf(from: number, to: number): Direction {
  const scale = Math.max(Math.abs(from), Math.abs(to));
  if (Math.abs(to - from) <= DIRECTION_TOLERANCE * scale) return "same";
  return to > from ? "up" : "down";
}

/** Evaluates the expression at `from` and `to` with the core evaluator (no eval) and derives the truth. */
export function computeTruth(probe: ProbeSpec): TruthResult {
  const compiled = compile(probe.expr);
  if (!compiled.ok) return { ok: false, reason: `expression does not compile: ${compiled.error.message}` };
  const start = compiled.value.safeRun(scopeOf(probe.from));
  const end = compiled.value.safeRun(scopeOf(probe.to));
  if (!start.ok) return { ok: false, reason: `evaluation at from failed: ${start.error.message}` };
  if (!end.ok) return { ok: false, reason: `evaluation at to failed: ${end.error.message}` };
  return { ok: true, truth: probe.kind === "direction" ? directionOf(start.value, end.value) : end.value };
}
