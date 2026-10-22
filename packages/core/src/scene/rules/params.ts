import type { SceneSpec } from "../../contracts.js";

/** Every name a `$param` may resolve to: params, interaction targets, derived values, state. */
export function declaredParams(spec: SceneSpec): ReadonlySet<string> {
  const names = new Set<string>(Object.keys(spec.model.params ?? {}));
  for (const n of (spec.interaction ?? []).flatMap(setsOf)) names.add(n);
  Object.keys(spec.model.derived ?? {}).forEach((n) => names.add(n));
  Object.keys(spec.model.simulation?.state ?? {}).forEach((n) => names.add(n));
  return names;
}

/** Params a reader can drive: an interaction target or a declared param (not a constant or derived value). */
export function drivableParams(spec: SceneSpec): ReadonlySet<string> {
  const names = new Set<string>();
  for (const n of (spec.interaction ?? []).flatMap(setsOf)) names.add(n);
  for (const [name, decl] of Object.entries(spec.model.params ?? {}))
    if (typeof decl === "object") names.add(name);
  return names;
}

type Interaction = NonNullable<SceneSpec["interaction"]>[number];

/** The params an interaction writes: `sets`, and `setsY` for a 2D drag. */
export const setsOf = (i: Interaction): string[] =>
  [i.sets, i.setsY].filter((n): n is string => n !== undefined && n !== "");

/** Number of controls the figure shows: declared interactions except `drag` (a mark moved by hand, not a control). */
export const interactionCount = (spec: SceneSpec): number =>
  (spec.interaction ?? []).filter((i) => i.kind !== "drag").length;
