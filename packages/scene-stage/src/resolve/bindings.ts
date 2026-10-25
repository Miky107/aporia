import { bindingValue } from "./binding-cache.js";
import type { StageSpec } from "../schema.js";
import type { CompiledStage, StageContext } from "../types.js";
import type { NodePose } from "./properties.js";

type Binding = StageSpec["bindings"][number];
export function orderBindings(spec: StageSpec): Binding[] {
  const byKey = new Map(spec.bindings.map((b) => [`${b.target}.${b.property}`, b]));
  if (byKey.size !== spec.bindings.length)
    throw new Error("multiple stage bindings own one property");
  const done = new Set<string>(),
    active = new Set<string>(),
    result: Binding[] = [];
  const visit = (b: Binding): void => {
    const key = `${b.target}.${b.property}`;
    if (done.has(key)) return;
    if (active.has(key)) throw new Error("cyclic stage bindings");
    active.add(key);
    for (const s of Object.values(b.sources)) {
      const dependency = byKey.get(`${s.node}.${s.property}`);
      if (dependency) visit(dependency);
    }
    active.delete(key);
    done.add(key);
    result.push(b);
  };
  spec.bindings.forEach(visit);
  return result;
}
export function bindProperties(
  stage: CompiledStage,
  props: Map<string, NodePose>,
  context: StageContext,
): void {
  for (const b of stage.bindings) {
    const locals = Object.fromEntries(
      Object.entries(b.sources).map(([name, source]) => {
        const raw = props.get(source.node)?.[source.property];
        const value: unknown = Array.isArray(raw) ? raw[source.index ?? 0] : raw;
        if (typeof value !== "number" || !Number.isFinite(value))
          throw new Error(`invalid stage binding source: ${source.node}.${source.property}`);
        return [name, value];
      }),
    );
    props.set(b.target, {
      ...props.get(b.target),
      [b.property]: bindingValue({ stage, binding: b, params: context.params, locals }),
    });
  }
}
