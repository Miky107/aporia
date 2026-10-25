import { Vector2 } from "three";
import type { Bounds, Matrix2, Point } from "../types.js";
import { bounds, corners, inverse, transform } from "../geometry/affine.js";
/** Native canvas, projected annotations and pointer rays share one panel transform. */
export class SpatialPanel {
  constructor(
    readonly box: Bounds,
    readonly matrix: Matrix2 = [1, 0, 0, 1, 0, 0],
  ) {}
  drawable(): boolean {
    return (
      inverse(this.matrix) !== undefined &&
      this.box.width > 0 &&
      this.box.height > 0 &&
      intersectsClip(this.box, this.matrix)
    );
  }
  project(point: Point): Point {
    const p = transform(this.matrix, { x: point.x - this.box.x, y: point.y - this.box.y });
    return { ...point, x: p.x + this.box.x, y: p.y + this.box.y };
  }
  delta(point: Point, rect: Pick<DOMRect, "width" | "height">): readonly [number, number] {
    const extent = bounds(
        corners({ ...this.box, x: 0, y: 0 }).map((p) => transform(this.matrix, p)),
      ),
      inv = inverse(this.matrix);
    if (!inv || rect.width <= 0 || rect.height <= 0) return [0, 0];
    const x = (point.x * extent.width) / rect.width,
      y = (point.y * extent.height) / rect.height;
    return [inv[0] * x + inv[2] * y, inv[1] * x + inv[3] * y];
  }
  ndc(
    client: Point,
    rect: Pick<DOMRect, "left" | "top" | "width" | "height">,
  ): Vector2 | undefined {
    const box = bounds(corners({ ...this.box, x: 0, y: 0 }).map((p) => transform(this.matrix, p))),
      inv = inverse(this.matrix);
    if (!inv || rect.width <= 0 || rect.height <= 0) return undefined;
    const local = transform(inv, {
      x: box.x + ((client.x - rect.left) * box.width) / rect.width,
      y: box.y + ((client.y - rect.top) * box.height) / rect.height,
    });
    return new Vector2((2 * local.x) / this.box.width - 1, 1 - (2 * local.y) / this.box.height);
  }
}
/** Separating axes distinguish a real intersection from overlapping rotated bounding boxes. */
function intersectsClip(box: Bounds, matrix: Matrix2): boolean {
  const local = corners({ ...box, x: 0, y: 0 }),
    panel = local.map((p) => transform(matrix, p)),
    axes = [
      [1, 0],
      [0, 1],
      [-matrix[1], matrix[0]],
      [-matrix[3], matrix[2]],
    ];
  return axes.every(([x = 0, y = 0]) => {
    const length = Math.hypot(x, y),
      project = (p: Point) => p.x * (x / length) + p.y * (y / length),
      a = panel.map(project),
      b = local.map(project);
    return (
      Math.min(Math.max(...a), Math.max(...b)) - Math.max(Math.min(...a), Math.min(...b)) > 1e-9
    );
  });
}
