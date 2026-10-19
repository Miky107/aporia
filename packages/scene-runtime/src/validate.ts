import { runChecks, validateScene, type SceneSpec } from "@aporia/core";
import { catalog } from "./catalog/index.js";
import { asString } from "./props/read.js";

const cache = new WeakMap<object, readonly string[]>();

function problemsOf(spec: SceneSpec): string[] {
  const rules = validateScene(spec, catalog).violations.map((v) => `${v.path}: ${v.message}`);
  const aliases = spec.primitives.filter((p) => p.type === "curve").map((p) => asString(p.id, ""));
  const checks = runChecks(spec.model, { aliases: ["f", "model", ...aliases] })
    .filter((c) => !c.ok)
    .map((c) => `model.checks[${String(c.index)}]: ${c.message}`);
  return [...rules, ...checks];
}

/** Composition rules plus `model.checks` (ADR-028 §2); an empty list means the spec may be painted. Memoized per spec object. */
export function specProblems(spec: SceneSpec): readonly string[] {
  const hit = cache.get(spec);
  if (hit) return hit;
  const made = problemsOf(spec);
  cache.set(spec, made);
  return made;
}
