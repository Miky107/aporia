import { evaluate, parse } from "@aporia/core";
import type { ChallengeDraft } from "@aporia/core/generated";
import { numbersIn } from "./novelty.js";

/** The engine's value of an expression, and the checks on a computed result that both the draft and the answer key share. */

export type Grounded =
  | { readonly ok: true; readonly value: number | null }
  | { readonly ok: false; readonly reason: string };

export type Evaluated =
  | { readonly ok: true; readonly value: number }
  | { readonly ok: false; readonly reason: "parse" | "evaluate" };

/** The engine's value of one arithmetic expression. The model never states the number (ADR-035 §7). */
export function evaluateExpr(expr: string): Evaluated {
  const ast = parse(expr);
  if (!ast.ok) return { ok: false, reason: "parse" };
  const value = evaluate(ast.value);
  return value.ok && Number.isFinite(value.value)
    ? { ok: true, value: value.value }
    : { ok: false, reason: "evaluate" };
}

/** The engine's value of the draft's answer: null when the answer is not a number, an error when the expression fails. */
export function groundedValue(draft: Pick<ChallengeDraft, "answer">): Grounded {
  const claim = draft.answer?.claim;
  if (claim === undefined) return { ok: true, value: null };
  const expr = claim.grounding.expr;
  if (claim.grounding.mode !== "computed" || expr === undefined)
    return { ok: false, reason: "grounding.mode" };
  const value = evaluateExpr(expr);
  return value.ok
    ? { ok: true, value: value.value }
    : { ok: false, reason: `grounding.${value.reason}` };
}

/** Relative tolerance for a stated value against the engine's; absolute near zero. */
export function sameValue(expected: number, stated: number, rel = 0.01): boolean {
  const scale = Math.max(Math.abs(expected), 1e-9);
  return Math.abs(expected - stated) <= Math.max(rel * scale, 1e-6);
}

/** The result written in the problem text is a leak, unless it is one of the givens. */
export function leaksValue(problem: string, value: number, expr: string): boolean {
  const givens = numbersIn(expr);
  if (givens.some((given) => sameValue(given, value, 1e-9))) return false;
  return numbersIn(problem).some((written) => sameValue(value, written, 0.005));
}
