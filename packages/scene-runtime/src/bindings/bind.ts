import type { SceneSpec } from "@aporia/core";
import type { Params } from "../model/index.js";
import type { Props } from "../props/read.js";
import { substituteParams } from "./substitute.js";

type Binding = NonNullable<SceneSpec["bindings"]>[number];
type Primitive = SceneSpec["primitives"][number];

/** Prop values a binding writes, by primitive id. */
export type BindingTargets = ReadonlyMap<string, Readonly<Record<string, number>>>;

/** A prop is driven by the control only if it holds a plain number or a `$param`; derived refs and expressions already follow the params. */
const isOverridable = (current: unknown): boolean =>
  current === undefined ||
  typeof current === "number" ||
  (typeof current === "string" && current.startsWith("$"));

/** O(bindings x targets): the values every binding writes under these params. */
export function bindingTargets(bindings: readonly Binding[], params: Params): BindingTargets {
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

/** O(size of the primitive's props): one primitive with bindings applied, then `$param` substituted. Pure. */
export function bindOne(primitive: Primitive, targets: BindingTargets, params: Params): Props {
  const bound = Object.entries(targets.get(primitive.id) ?? {}).filter(([prop]) =>
    isOverridable((primitive as Props)[prop]),
  );
  const props = { ...primitive, ...Object.fromEntries(bound) } as Props;
  // Stage owns expression evaluation and needs the original gesture bindings.
  if (primitive.type === "stage") {
    const { composition, ...outer } = props;
    return { ...(substituteParams(outer, params) as Props), composition };
  }
  return substituteParams(props, params) as Props;
}

/** Primitive props with bindings applied, then `$param` substituted. Pure: the spec is never mutated. */
export function bindPrimitives(spec: SceneSpec, params: Params): Props[] {
  const targets = bindingTargets(spec.bindings ?? [], params);
  return spec.primitives.map((primitive) => bindOne(primitive, targets, params));
}
