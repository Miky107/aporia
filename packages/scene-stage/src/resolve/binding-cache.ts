import { compile, freeVariables } from "@aporia/core";
import type { StageSpec } from "../schema.js";
import type { CompiledStage } from "../types.js";
type Binding = StageSpec["bindings"][number];
interface Cached {
  readonly params: readonly string[];
  key?: string;
  value?: number;
}
const cache = new WeakMap<Binding, Cached>();
/** Reuse a dependency result until an actual source or referenced model value changes. */
export function bindingValue(input: {
  stage: CompiledStage;
  binding: Binding;
  params: Readonly<Record<string, number>>;
  locals: Readonly<Record<string, number>>;
}): number {
  const { stage, binding, params, locals } = input;
  let prior = cache.get(binding);
  if (!prior) {
    const compiled = compile(binding.expr);
    if (!compiled.ok) throw new Error(`stage binding: ${compiled.error.message}`);
    const names = new Set([
      ...compiled.value.params,
      ...freeVariables(compiled.value.ast, true).filter((name) => !Object.hasOwn(locals, name)),
    ]);
    prior = { params: [...names] };
    cache.set(binding, prior);
  }
  const key = JSON.stringify([prior.params.map((name) => params[name]), locals]);
  if (prior.key === key && prior.value !== undefined) return prior.value;
  const value = stage.evaluate(binding.expr, params, locals);
  prior.key = key;
  prior.value = value;
  return value;
}
