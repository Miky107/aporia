import { Matrix4, Vector3, Vector4, type Box3, type Camera } from "three";
import type { Bounds, Point } from "../types.js";
const FRUSTUM_CORNERS = [-1, 1].flatMap((x) =>
  [-1, 1].flatMap((y) => [-1, 1].map((z) => new Vector3(x, y, z))),
);
const FACES = [
  [0, 1, 3, 2],
  [4, 6, 7, 5],
  [0, 4, 5, 1],
  [2, 3, 7, 6],
  [0, 2, 6, 4],
  [1, 5, 7, 3],
] as const;
/** Clip bounding faces in homogeneous coordinates before dividing by depth. */
export function projectedBoundsPoints(box: Box3, camera: Camera, viewport: Bounds): Point[] {
  const matrix = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    vertices: Vector4[] = [];
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z])
        vertices.push(new Vector4(x, y, z, 1).applyMatrix4(matrix));
  const clipped = FACES.flatMap((face) => {
    let polygon = face.map((index) => vertices[index] as Vector4);
    for (let plane = 0; plane < 6; plane += 1) polygon = clip(polygon, plane);
    return polygon;
  });
  const inverse = matrix.clone().invert();
  for (const corner of FRUSTUM_CORNERS) {
    const p = corner.clone().applyMatrix4(inverse);
    if (box.containsPoint(p)) clipped.push(new Vector4(corner.x, corner.y, corner.z, 1));
  }
  return clipped
    .filter((p) => p.w > 0)
    .map((p) => ({
      x: viewport.x + ((p.x / p.w + 1) * viewport.width) / 2,
      y: viewport.y + ((1 - p.y / p.w) * viewport.height) / 2,
    }));
}
function distance(point: Vector4, plane: number): number {
  const value = [point.x, point.y, point.z][Math.floor(plane / 2)] ?? 0;
  return point.w + (plane % 2 === 0 ? value : -value);
}
function clip(vertices: readonly Vector4[], plane: number): Vector4[] {
  const result: Vector4[] = [];
  let previous = vertices.at(-1);
  if (!previous) return result;
  let before = distance(previous, plane);
  for (const current of vertices) {
    const after = distance(current, plane);
    if (before >= 0 !== after >= 0)
      result.push(previous.clone().lerp(current, before / (before - after)));
    if (after >= 0) result.push(current);
    previous = current;
    before = after;
  }
  return result;
}
