import { expect, it } from "vitest";
import { Box3, Vector3 } from "three";
import { createSpatialCamera } from "./camera.js";
import { projectedBoundsPoints } from "./frustum-bounds.js";
it.each(["perspective", "orthographic"] as const)(
  "clips bounds crossing the camera plane without dropping visible geometry (%s)",
  (projection) => {
    const camera = createSpatialCamera(
        {
          id: "view",
          mode: "3d",
          projection,
          box: [0, 0, 400, 300],
          center: [0, 0],
          scale: 1,
          camera: { position: [0, 0, 10], target: [0, 0, 0], fov: 45 },
        },
        4 / 3,
      ),
      viewport = { x: 0, y: 0, width: 400, height: 300 };
    const points = projectedBoundsPoints(
      new Box3(new Vector3(-1, -1, 7), new Vector3(1, 1, 11)),
      camera,
      viewport,
    );
    expect(points.length).toBeGreaterThan(0);
    for (const point of points) {
      expect(point.x).toBeGreaterThanOrEqual(-1e-7);
      expect(point.x).toBeLessThanOrEqual(400 + 1e-7);
      expect(point.y).toBeGreaterThanOrEqual(-1e-7);
      expect(point.y).toBeLessThanOrEqual(300 + 1e-7);
    }
    expect(
      projectedBoundsPoints(
        new Box3(new Vector3(-1, -1, 19), new Vector3(1, 1, 21)),
        camera,
        viewport,
      ),
    ).toHaveLength(0);
    expect(
      projectedBoundsPoints(
        new Box3(new Vector3(-1, -1, -20002), new Vector3(1, 1, -20000)),
        camera,
        viewport,
      ),
    ).toHaveLength(0);
  },
);
