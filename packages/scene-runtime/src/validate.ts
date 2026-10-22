import { presentationProblems } from "./presentation/index.js";
import { runChecks, validateScene, type SceneSpec } from "@aporia/core";
import { catalog } from "./catalog/index.js";
import { rulesFor } from "./spec/rules.js";
import { asString } from "./props/read.js";
import { NO_EXTENSIONS, type SpecExtensions } from "./spec-extensions.js";

const cache = new WeakMap<object, readonly string[]>();

/**
 * O(P + D) The model as its checks read it: `splitSpec` keeps declared params and derived values in the extensions, so
 * they are put back here, otherwise every `$name` a check uses would be an unknown parameter.
 */
function checkedModel(model: SceneSpec["model"], ext: SpecExtensions): SceneSpec["model"] {
  if (Object.keys(ext.params).length === 0 && Object.keys(ext.derived).length === 0) return model;
  return {
    ...model,
    params: { ...ext.params, ...model.params },
    derived: { ...ext.derived, ...model.derived },
  };
}

function problemsOf(spec: SceneSpec, ext: SpecExtensions, extended: boolean): string[] {
  const rules = validateScene(spec, catalog, {
    rules: rulesFor(ext, extended),
  }).violations.map((v) => `${v.path}: ${v.message}`);
  const aliases = spec.primitives.filter((p) => p.type === "curve").map((p) => asString(p.id, ""));
  const checks = runChecks(checkedModel(spec.model, ext), { aliases: ["f", "model", ...aliases] })
    .filter((c) => !c.ok)
    .map((c) => `model.checks[${String(c.index)}]: ${c.message}`);
  return [
    ...rules,
    ...checks,
    ...presentationProblems({
      ...spec,
      model: checkedModel(spec.model, ext),
      presentation: ext.presentation,
    }),
  ];
}

/**
 * Composition rules plus `model.checks` (ADR-028 §2); an empty list means the spec may be painted.
 * Memoized per spec object. Complexity: O(rules * spec size) once, O(1) afterwards.
 */
export function specProblems(
  spec: SceneSpec,
  ext: SpecExtensions = NO_EXTENSIONS,
  extended = false,
): readonly string[] {
  const hit = cache.get(spec);
  if (hit) return hit;
  const made = problemsOf(spec, ext, extended);
  cache.set(spec, made);
  return made;
}
