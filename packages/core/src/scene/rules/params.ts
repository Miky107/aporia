import type { SceneSpec } from "../../contracts.js";

/** Every name a `$param` may resolve to: params, the deprecated control, interaction targets, derived values, state. */
export function declaredParams(spec: SceneSpec): ReadonlySet<string> {
  const names = new Set<string>(Object.keys(spec.model.params ?? {}));
  if (spec.control?.param) names.add(spec.control.param);
  (spec.interaction ?? []).forEach((i) => i.sets && names.add(i.sets));
  Object.keys(spec.model.derived ?? {}).forEach((n) => names.add(n));
  Object.keys(spec.model.simulation?.state ?? {}).forEach((n) => names.add(n));
  return names;
}

/** Params a learner can drive: a control, an interaction target or a declared param (not a constant or derived value). */
export function drivableParams(spec: SceneSpec): ReadonlySet<string> {
  const names = new Set<string>();
  if (spec.control?.param) names.add(spec.control.param);
  (spec.interaction ?? []).forEach((i) => i.sets && names.add(i.sets));
  for (const [name, decl] of Object.entries(spec.model.params ?? {}))
    if (typeof decl === "object") names.add(name);
  return names;
}

/** Number of interactions, counting the deprecated `control` once when it is not mirrored in `interaction`. */
export const interactionCount = (spec: SceneSpec): number =>
  Math.max(spec.interaction?.length ?? 0, spec.control ? 1 : 0);
