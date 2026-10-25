import { compile, freeVariables } from "@aporia/core";
import type { StageNode } from "../schema.js";
import type { StageContext } from "../types.js";
import { NUMERIC_PROPERTIES } from "./property-names.js";
type Phase = "properties" | "geometry";
type Local = "width" | "height" | "time";
type Locals = Readonly<Record<string, Local | "sample">>;
interface Dependencies {
  readonly names: Set<string>;
  readonly locals: Set<Local>;
  readonly fallback: Map<string, Local>;
  locale: boolean;
}
const cache = new WeakMap<StageNode, Partial<Record<Phase, Dependencies>>>();
/** Compile references once; include evaluator fallback and shadowable constants. */
export function dependencyKey(node: StageNode, context: StageContext, phase: Phase): string {
  const phases = cache.get(node) ?? {};
  let deps = phases[phase];
  if (!deps) {
    deps = { names: new Set(), locals: new Set(), fallback: new Map(), locale: false };
    if (phase === "properties") propertyDependencies(node, deps);
    else geometryDependencies(node, deps);
    phases[phase] = deps;
    cache.set(node, phases);
  }
  return JSON.stringify([
    [...deps.names].map((name) => context.params[name]),
    [...deps.locals].map((key) => context[key]),
    [...deps.fallback].map(([name, key]) =>
      Object.hasOwn(context.params, name) ? null : context[key],
    ),
    deps.locale ? context.locale : null,
  ]);
}
function propertyDependencies(node: StageNode, result: Dependencies): void {
  expressions(
    result,
    NUMERIC_PROPERTIES.map((key) => node[key]),
    { viewportWidth: "width", viewportHeight: "height" },
  );
  expressions(result, [node.value, node.affine, node.points].flat(3), {});
  if (node.text === undefined) return;
  result.locale = true;
  for (const match of node.text.matchAll(/\{([A-Za-z][\w]*)\}/g))
    if (match[1]) result.names.add(match[1]);
}
function geometryDependencies(node: StageNode, result: Dependencies): void {
  const locals: Locals =
    node.kind === "vectorField" ? { x: "sample", y: "sample" } : { x: "sample", t: "sample" };
  expressions(result, [node.expr, ...(node.map ?? [])], locals);
  expressions(result, node.deformation ?? [], { x: "sample", y: "sample", z: "sample", t: "time" });
  if (node.kind === "trace") result.locals.add("time");
}
function expressions(deps: Dependencies, values: readonly unknown[], locals: Locals): void {
  for (const value of values) {
    if (typeof value !== "string") continue;
    const parsed = compile(value);
    if (!parsed.ok) throw new Error(`stage expression: ${parsed.error.message}`);
    for (const name of parsed.value.params) {
      deps.names.add(name);
      const key = locals[name];
      if (key !== undefined && key !== "sample") deps.fallback.set(name, key);
    }
    for (const name of freeVariables(parsed.value.ast, true)) {
      const key = locals[name];
      if (key === undefined) deps.names.add(name);
      else if (key !== "sample") deps.locals.add(key);
    }
  }
}
