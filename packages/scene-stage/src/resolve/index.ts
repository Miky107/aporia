import { stageRegions } from "../geometry/regions.js";
import { nodeViewport } from "../geometry/viewports.js";
import { projectedPoint } from "./projected.js";
import type { CompiledStage, ResolvedNode, StageContext } from "../types.js";
import { STAGE_LIMITS } from "../schema.js";
import { resolvePoses, clockContext } from "./poses.js";
import { localBounds } from "./local.js";
import { cachedPaths } from "./cache.js";
import { createLayout } from "./layout-model.js";
import { createWorld } from "./world.js";

export function resolveStage(stage: CompiledStage, given: StageContext): ResolvedNode[] {
  const props = resolvePoses(stage, given),
    context = clockContext(stage, given, props);
  const paths = new Map<string, ReturnType<typeof cachedPaths>>();
  let count = 0;
  for (const node of stage.order) {
    const geometry = cachedPaths(stage, node, props.get(node.id) ?? {}, context);
    count += geometry.reduce((sum, path) => sum + path.points.length, 0);
    if (count > STAGE_LIMITS.points) throw new Error("stage geometry exceeds point budget");
    paths.set(node.id, geometry);
  }
  const regions = new Map(stageRegions(stage, context).map((region) => [region.id, region.box]));
  const own = new Map(
    stage.order.map((n) => [
      n.id,
      n.kind === "space3d"
        ? {
            ...(regions.get(nodeViewport(stage, n.id)) ?? {
              width: context.width,
              height: context.height,
            }),
            x: 0,
            y: 0,
          }
        : localBounds(n, props.get(n.id) ?? {}, paths.get(n.id) ?? [], context),
    ]),
  );
  const layout = createLayout(
    stage,
    props,
    own,
    stage.spec.responsive ? context.width - 32 : Infinity,
  );
  const world = createWorld({ stage, props, paths, own, layout, context });
  return stage.order.map((node) => ({
    source: node,
    projection: projectedPoint(stage, node, context),
    props: props.get(node.id) ?? {},
    transform: world.matrix(node.id),
    bounds: world.measure(node.id),
    paths: world.paths(node.id),
    points: world.paths(node.id).flatMap((p) => p.points),
    children: [],
  }));
}
