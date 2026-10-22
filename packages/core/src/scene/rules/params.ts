import type { SceneSpec } from "../../contracts.js";

/** Every name a `$param` may resolve to: params, interaction targets, derived values, state. */
export function declaredParams(spec: SceneSpec): ReadonlySet<string> {
  const names = new Set<string>(Object.keys(spec.model.params ?? {}));
  (spec.interaction ?? []).forEach((i) => i.sets && names.add(i.sets));
  Object.keys(spec.model.derived ?? {}).forEach((n) => names.add(n));
  Object.keys(spec.model.simulation?.state ?? {}).forEach((n) => names.add(n));
  return names;
}

/** Params a reader can drive: an interaction target or a declared param (not a constant or derived value). */
export function drivableParams(spec: SceneSpec): ReadonlySet<string> {
  const names = new Set<string>();
  (spec.interaction ?? []).forEach((i) => i.sets && names.add(i.sets));
  for (const [name, decl] of Object.entries(spec.model.params ?? {}))
    if (typeof decl === "object") names.add(name);
  return names;
}

/** Number of declared interactions. */
export const interactionCount = (spec: SceneSpec): number => spec.interaction?.length ?? 0;
