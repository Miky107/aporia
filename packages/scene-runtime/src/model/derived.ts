import { RenderError } from "../props/read.js";
import type { ExpressionEvaluator } from "./evaluator.js";

const IDENTIFIER = /[A-Za-z_]\w*/g;

/** Evaluation order of `model.derived`: a value after the values its expression names (Kahn). O(d + edges); throws on cycles. */
export function derivedOrder(exprs: Readonly<Record<string, string>>): string[] {
  const names = Object.keys(exprs);
  const known = new Set(names);
  const needs = new Map(names.map((n) => [n, new Set((exprs[n] ?? "").match(IDENTIFIER)?.filter((w) => known.has(w) && w !== n) ?? [])]));
  const done: string[] = [];
  const pending = new Set(names);
  while (pending.size > 0) {
    const ready = [...pending].filter((n) => [...(needs.get(n) ?? [])].every((d) => done.includes(d)));
    if (ready.length === 0) throw new RenderError("model.derived has a dependency cycle");
    for (const n of ready) {
      done.push(n);
      pending.delete(n);
    }
  }
  return done;
}

/** Values of `model.derived`, each expression seeing the ones before it as variables. O(d) evaluations (compiled once). */
export function evalDerived(exprs: Readonly<Record<string, string>>, evaluate: ExpressionEvaluator): Record<string, number> {
  const values: Record<string, number> = {};
  for (const name of derivedOrder(exprs)) values[name] = evaluate(exprs[name] ?? "", values);
  return values;
}

/** An evaluator that sees the derived values as variables (explicit `vars` win). */
export function withDerived(evaluate: ExpressionEvaluator, derived: Readonly<Record<string, number>>): ExpressionEvaluator {
  return Object.keys(derived).length === 0 ? evaluate : (source, vars = {}) => evaluate(source, { ...derived, ...vars });
}
