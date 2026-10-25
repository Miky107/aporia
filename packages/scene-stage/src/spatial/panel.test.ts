import { expect, it } from "vitest";
import { SpatialPanel } from "./panel.js";
import { bounds, corners, transform } from "../geometry/affine.js";
import type { Matrix2 } from "../types.js";
it("uses the same transformed panel for projected points and inverse pointer rays at host scales", () => {
  const box = { x: 30, y: 20, width: 400, height: 200 };
  for (const matrix of [
    [1, 0, 0, 1, 0, 0],
    [0.6, 0.3, -0.3, 0.6, 80, 20],
    [-0.5, 0, 0, 1.2, 250, 10],
  ] as Matrix2[]) {
    const panel = new SpatialPanel(box, matrix),
      local = { x: 300, y: 50 },
      screen = panel.project({ x: box.x + local.x, y: box.y + local.y, z: 0.2 }),
      extent = bounds(corners({ ...box, x: 0, y: 0 }).map((p) => transform(matrix, p))),
      rect = { left: 100, top: 200, width: extent.width * 1.7, height: extent.height * 1.3 },
      client = {
        x: rect.left + (screen.x - box.x - extent.x) * 1.7,
        y: rect.top + (screen.y - box.y - extent.y) * 1.3,
      };
    expect(panel.ndc(client, rect)?.x).toBeCloseTo(0.5);
    expect(panel.ndc(client, rect)?.y).toBeCloseTo(0.5);
    const delta = panel.delta(
      { x: (matrix[0] * 10 + matrix[2] * -20) * 1.7, y: (matrix[1] * 10 + matrix[3] * -20) * 1.3 },
      rect,
    );
    expect(delta[0]).toBeCloseTo(10);
    expect(delta[1]).toBeCloseTo(-20);
    expect(screen.z).toBe(0.2);
  }
});
it("refuses singular panels or unresolved host dimensions", () => {
  const panel = new SpatialPanel({ x: 0, y: 0, width: 100, height: 100 }, [0, 0, 0, 0, 0, 0]);
  expect(panel.drawable()).toBe(false);
  expect(panel.ndc({ x: 10, y: 10 }, { left: 0, top: 0, width: 100, height: 100 })).toBeUndefined();
  expect(
    new SpatialPanel(panel.box).ndc({ x: 0, y: 0 }, { left: 0, top: 0, width: 0, height: 0 }),
  ).toBeUndefined();
});
it("hides wholly clipped panels even when rotated bounding boxes overlap", () => {
  const box = { x: 0, y: 0, width: 100, height: 100 };
  expect(new SpatialPanel(box, [1, 0, 0, 1, 1000, 0]).drawable()).toBe(false);
  expect(new SpatialPanel(box, [1, 1, -1, 1, 170, 70]).drawable()).toBe(false);
  expect(new SpatialPanel(box, [0, 1, -1, 0, 100, 0]).drawable()).toBe(true);
  expect(new SpatialPanel(box, [1, 0, 0, 1, 99, 0]).drawable()).toBe(true);
});
