import { runChecks, validateScene, type SceneSpec } from "@aporia/core";
import { rulesFor } from "./spec/rules.js";
import { extendedCatalog } from "./spec/catalog-ext.js";
import { asString } from "./props/read.js";
import { NO_EXTENSIONS, type SpecExtensions } from "./spec-extensions.js";

const cache = new WeakMap<object, readonly string[]>();

function problemsOf(spec: SceneSpec, ext: SpecExtensions, extended: boolean): string[] {
  const rules = validateScene(spec, extendedCatalog, { rules: rulesFor(ext, extended) }).violations.map((v) => `${v.path}: ${v.message}`);
  const aliases = spec.primitives.filter((p) => p.type === "curve").map((p) => asString(p.id, ""));
  const checks = runChecks(spec.model, { aliases: ["f", "model", ...aliases] })
    .filter((c) => !c.ok)
    .map((c) => `model.checks[${String(c.index)}]: ${c.message}`);
  return [...rules, ...checks];
}

/**
 * Composition rules plus `model.checks` (ADR-028 §2); an empty list means the spec may be painted.
 * Memoized per spec object. Complexity: O(rules * spec size) once, O(1) afterwards.
 */
export function specProblems(spec: SceneSpec, ext: SpecExtensions = NO_EXTENSIONS, extended = false): readonly string[] {
  const hit = cache.get(spec);
  if (hit) return hit;
  const made = problemsOf(spec, ext, extended);
  cache.set(spec, made);
  return made;
}
