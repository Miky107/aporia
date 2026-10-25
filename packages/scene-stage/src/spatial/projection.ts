import { projectedBoundsPoints } from "./frustum-bounds.js";
import { Vector3, type Object3D } from "three";
import { worldBounds, type Entry, type SceneGraph } from "@aporia/scene-3d/kernel";
import { projectPoint, type SpatialCamera } from "./camera.js";
import type { SpatialPanel } from "./panel.js";
import { bounds } from "../geometry/affine.js";
import { anchor } from "../resolve/local.js";
import type { Bounds, Point, ProjectionAnchor } from "../types.js";
import { spatialOpacity } from "./pose.js";
interface Projection {
  readonly graph: SceneGraph;
  readonly camera: SpatialCamera;
  readonly panel: SpatialPanel;
}
export function projectSpatial(
  view: Projection,
  request: {
    object: string | undefined;
    point: readonly number[];
    anchor: ProjectionAnchor;
  },
): Point | undefined {
  const entry = request.object ? view.graph.byId.get(request.object) : undefined,
    root = entry?.wrapper ?? view.graph.root;
  if (!projectable(request.object, entry, root)) return undefined;
  const point =
    request.anchor === "origin"
      ? origin(view, root, request.point)
      : projectedAnchor(view, root, request.anchor);
  return point ? { ...point, opacity: entry ? spatialOpacity(entry) : 1 } : undefined;
}
function shown(object: Object3D): boolean {
  for (let current: Object3D | null = object; current; current = current.parent)
    if (!current.visible) return false;
  return true;
}
function origin(view: Projection, object: Object3D, point: readonly number[]): Point | undefined {
  if (point.length !== 3 || !point.every(Number.isFinite))
    throw new Error("invalid projected point");
  const world = new Vector3(...(point as [number, number, number])).applyMatrix4(
      object.matrixWorld,
    ),
    screen = projectPoint(world.toArray(), view.camera, view.panel.box);
  if (!screen) return undefined;
  const p = view.panel.project(screen),
    b = view.panel.box;
  return p.x >= b.x - 1e-7 &&
    p.x <= b.x + b.width + 1e-7 &&
    p.y >= b.y - 1e-7 &&
    p.y <= b.y + b.height + 1e-7
    ? p
    : undefined;
}
function projectedAnchor(
  view: Projection,
  object: Object3D,
  side: ProjectionAnchor,
): Point | undefined {
  const box = worldBounds([object]);
  if (box.isEmpty()) return undefined;
  const points = projectedBoundsPoints(box, view.camera, view.panel.box).map((point) =>
    view.panel.project(point),
  );
  if (!points.length) return undefined;
  const clipped = intersection(bounds(points), view.panel.box);
  return clipped ? anchor(clipped, side) : undefined;
}
function intersection(a: Bounds, b: Bounds): Bounds | undefined {
  const x = Math.max(a.x, b.x),
    y = Math.max(a.y, b.y),
    right = Math.min(a.x + a.width, b.x + b.width),
    bottom = Math.min(a.y + a.height, b.y + b.height);
  return right >= x && bottom >= y ? { x, y, width: right - x, height: bottom - y } : undefined;
}

function projectable(id: string | undefined, entry: Entry | undefined, root: Object3D): boolean {
  return !(id && !entry) && shown(root) && (!entry || spatialOpacity(entry) > 0);
}
