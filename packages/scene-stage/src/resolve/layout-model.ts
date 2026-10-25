import type { Bounds, CompiledStage, Point } from "../types.js";
import type { NodePose } from "./properties.js";
import { bounds, corners, poseMatrix, transform } from "../geometry/affine.js";
import { layoutOffsets } from "./layout.js";

export interface LayoutModel {
  readonly intrinsic: (id: string) => Bounds;
  readonly offset: (id: string) => Point;
}
export function createLayout(
  stage: CompiledStage,
  props: ReadonlyMap<string, NodePose>,
  own: ReadonlyMap<string, Bounds>,
  available = Infinity,
): LayoutModel {
  const cached = new Map<string, Bounds>(),
    offsets = new Map<string, Point>();
  const local = (id: string): Bounds =>
    bounds(corners(intrinsic(id)).map((p) => transform(poseMatrix(props.get(id) ?? {}), p)));
  const intrinsic = (id: string): Bounds => {
    const old = cached.get(id);
    if (old) return old;
    const node = stage.byId.get(id);
    if (node?.kind !== "group") return own.get(id) ?? { x: 0, y: 0, width: 0, height: 0 };
    const children = stage.children.get(id) ?? [];
    const placement = layoutOffsets(node, children, local, available);
    placement.forEach((p, key) => offsets.set(key, p));
    const points = children.flatMap((n) => {
      const b = local(n.id),
        o = placement.get(n.id) ?? { x: 0, y: 0 };
      return corners({ ...b, x: b.x + o.x, y: b.y + o.y });
    });
    const b = bounds(points);
    cached.set(id, b);
    return b;
  };
  stage.order.forEach((n) => {
    intrinsic(n.id);
  });
  return { intrinsic, offset: (id) => offsets.get(id) ?? { x: 0, y: 0 } };
}
