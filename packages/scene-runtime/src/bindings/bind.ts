import type { SceneSpec } from "@aporia/core";
import type { Params } from "../model/index.js";
import type { Props } from "../props/read.js";
import { substituteParams } from "./substitute.js";

type Binding = NonNullable<SceneSpec["bindings"]>[number];

/** A prop is driven by the control only if it holds a plain number or a `$param`; derived refs and expressions already follow the params. */
const isOverridable = (current: unknown): boolean =>
  current === undefined || typeof current === "number" || (typeof current === "string" && current.startsWith("$"));

function targetsOf(bindings: readonly Binding[], params: Params): ReadonlyMap<string, Readonly<Record<string, number>>> {
  const byPrimitive = new Map<string, Record<string, number>>();
  for (const { param, to } of bindings) {
    const value = params[param];
    if (value === undefined) continue;
    for (const target of to) {
      const [id = "", prop = ""] = target.split(".");
      byPrimitive.set(id, { ...byPrimitive.get(id), [prop]: value });
    }
  }
  return byPrimitive;
}

/** Primitive props with bindings applied, then `$param` substituted. Pure: the spec is never mutated. */
export function bindPrimitives(spec: SceneSpec, params: Params): Props[] {
  const targets = targetsOf(spec.bindings ?? [], params);
  return spec.primitives.map((primitive) => {
    const bound = Object.entries(targets.get(primitive.id) ?? {}).filter(([prop]) =>
      isOverridable((primitive as Props)[prop]),
    );
    return substituteParams({ ...primitive, ...Object.fromEntries(bound) }, params) as Props;
  });
}
