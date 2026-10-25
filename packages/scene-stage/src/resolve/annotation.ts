import type { StageNode } from "../schema.js";
import type { Bounds, Matrix2, Point, StageContext } from "../types.js";
import { resolveGraphicBounds } from "./graphic.js";
import type { Subpath } from "../geometry/paths.js";
import type { NodePose } from "./properties.js";
import {
  bounds,
  corners,
  growthMatrix,
  multiply,
  poseMatrix,
  transform,
} from "../geometry/affine.js";
/** Anchor the measured annotation ink outside its source, retaining explicit screen offsets. */
export function annotationMatrix(
  node: StageNode,
  point: Point,
  input: { own: Bounds; props: NodePose; context: StageContext; paths: readonly Subpath[] },
): Matrix2 {
  const { own, props } = input;
  const project = node.project;
  if (!project) return [1, 0, 0, 1, 0, 0];
  const anchored = project.anchor !== "origin",
    local = multiply(
      poseMatrix(anchored ? { ...props, x: 0, y: 0 } : props),
      growthMatrix(own, Number(props["growth"] ?? 1), node.growthOrigin),
    );
  const offset = anchored
    ? alignment(measured(node, local, input), project.anchor, project.margin)
    : { x: 0, y: 0 };
  return multiply(
    [
      1,
      0,
      0,
      1,
      point.x + project.offset[0] + offset.x + (anchored ? Number(props["x"] ?? 0) : 0),
      point.y + project.offset[1] + offset.y + (anchored ? Number(props["y"] ?? 0) : 0),
    ],
    local,
  );
}
function alignment(box: Bounds, side: string, margin: number): Point {
  const center = { x: -box.x - box.width / 2, y: -box.y - box.height / 2 };
  if (side === "top") return { x: center.x, y: -box.y - box.height - margin };
  if (side === "bottom") return { x: center.x, y: -box.y + margin };
  if (side === "left") return { x: -box.x - box.width - margin, y: center.y };
  if (side === "right") return { x: -box.x + margin, y: center.y };
  return center;
}

function measured(
  node: StageNode,
  matrix: Matrix2,
  input: { own: Bounds; props: NodePose; context: StageContext; paths: readonly Subpath[] },
): Bounds {
  return (
    resolveGraphicBounds(node, input.props, input.context, { matrix }) ??
    bounds(
      (input.paths.length ? input.paths.flatMap((path) => path.points) : corners(input.own)).map(
        (point) => transform(matrix, point),
      ),
    )
  );
}
