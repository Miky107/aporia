import type { CompiledStage, ResolvedNode, StageContext } from "../types.js";
import { STAGE_LIMITS } from "../schema.js";
import { properties } from "./properties.js";
import { localBounds } from "./local.js";
import { cachedPaths } from "./cache.js";
import { createLayout } from "./layout-model.js";
import { createWorld } from "./world.js";
import { bindProperties } from "./bindings.js";

export function resolveStage(stage: CompiledStage, context: StageContext): ResolvedNode[] {
  const paramsKey = JSON.stringify(context.params);
  const props = new Map(stage.order.map((n) => [n.id, properties(stage, n, context, paramsKey)]));
  bindProperties(stage, props, context);
  for (const node of stage.order) {
    const parent = props.get(node.parent ?? node.coordinates ?? ""),
      p = props.get(node.id);
    if (parent && p)
      props.set(node.id, {
        ...p,
        opacity: Number(p["opacity"]) * Number(parent["opacity"]),
        visible: Number(p["visible"]) * Number(parent["visible"]),
      });
  }
  const paths = new Map(
    stage.order.map((n) => [n.id, cachedPaths(stage, n, props.get(n.id) ?? {}, context)]),
  );
  const count = [...paths.values()].reduce(
    (sum, ps) => sum + ps.reduce((n, p) => n + p.points.length, 0),
    0,
  );
  if (count > STAGE_LIMITS.points) throw new Error("stage geometry exceeds point budget");
  const own = new Map(
    stage.order.map((n) => [
      n.id,
      localBounds(n, props.get(n.id) ?? {}, paths.get(n.id) ?? [], context),
    ]),
  );
  const layout = createLayout(
    stage,
    props,
    own,
    stage.spec.responsive ? context.width - 32 : Infinity,
  );
  const world = createWorld({ stage, props, paths, own, layout });
  return stage.order.map((node) => ({
    source: node,
    props: props.get(node.id) ?? {},
    transform: world.matrix(node.id),
    bounds: world.measure(node.id),
    paths: world.paths(node.id),
    points: world.paths(node.id).flatMap((p) => p.points),
    children: [],
  }));
}
