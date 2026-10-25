import { STAGE_LIMITS } from "../schema.js";
import type { CompiledStage, StageContext, Point } from "../types.js";
import type { StageNode } from "../schema.js";
import type { Subpath } from "./paths.js";

/** Subdivide straight edges before a nonlinear map, preserving subpaths and holes. */
export function deform(
  stage: CompiledStage,
  node: StageNode,
  paths: readonly Subpath[],
  context: StageContext,
): Subpath[] {
  const map = node.deformation;
  if (paths.length > STAGE_LIMITS.points) throw new Error("deformation exceeds subpath budget");
  if (!map) return [...paths];
  let count = 0;
  return paths.map((path) => {
    const points: Point[] = [];
    const edges = Math.max(0, path.points.length - Number(!path.closed));
    const steps = Math.max(1, Math.min(64, Math.ceil(node.resolution / Math.max(1, edges))));
    count += edges * steps + Number(!path.closed && path.points.length > 0);
    if (count > STAGE_LIMITS.points) throw new Error("deformation exceeds point budget");
    for (let i = 0; i < edges; i++) {
      const a = path.points[i] as Point,
        b = path.points[(i + 1) % path.points.length] as Point;
      for (let j = 0; j < steps; j++)
        points.push(
          mapped({ x: a.x + ((b.x - a.x) * j) / steps, y: a.y + ((b.y - a.y) * j) / steps }),
        );
    }
    if (!path.closed && path.points.length) points.push(mapped(path.points.at(-1) as Point));
    return { closed: path.closed, points };
  });
  function mapped(p: Point): Point {
    const vars = { x: p.x, y: p.y, z: p.z ?? 0, t: context.time ?? 0 };
    return {
      x: stage.evaluate(map?.[0] ?? "x", context.params, vars),
      y: stage.evaluate(map?.[1] ?? "y", context.params, vars),
    };
  }
}
