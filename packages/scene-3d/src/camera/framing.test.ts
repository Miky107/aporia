import {
  Box3,
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Vector3,
} from "three";
import { expect, test } from "vitest";
import { frameBounds, worldBounds } from "./framing.js";
import { orbitFrom } from "./orbit-state.js";
test("world bounds include transformed children instead of object origins", () => {
  const root = new Group();
  root.position.set(12, -3, 4);
  root.scale.setScalar(2);
  const child = new Mesh(new BoxGeometry(2, 4, 6), new MeshBasicMaterial());
  child.position.set(3, 0, 0);
  root.add(child);
  const box = worldBounds([root]);
  expect(box.min.toArray()).toEqual([16, -7, -2]);
  expect(box.max.toArray()).toEqual([20, 1, 10]);
  child.visible = false;
  expect(worldBounds([root]).isEmpty()).toBe(true);
});
test.each([0.35, 1, 2.5])("frames displaced geometry at aspect %s", (aspect) => {
  const box = new Box3(new Vector3(100, -20, 3), new Vector3(106, -10, 12));
  const pose = frameBounds(box, orbitFrom([4, 3, 5], [0, 0, 0]), { fov: 40, aspect });
  expect(pose).toBeDefined();
  const camera = new PerspectiveCamera(40, aspect, 0.00001, 10000);
  camera.position.set(...(pose?.position ?? [0, 0, 0]));
  camera.lookAt(...(pose?.target ?? [0, 0, 0]));
  camera.updateMatrixWorld();
  for (const x of [100, 106])
    for (const y of [-20, -10])
      for (const z of [3, 12]) {
        const p = new Vector3(x, y, z).project(camera);
        expect(Math.abs(p.x)).toBeLessThan(1);
        expect(Math.abs(p.y)).toBeLessThan(1);
      }
});

test("nested frame roots are not duplicated and hidden ancestors exclude their geometry", () => {
  const root = new Group(),
    child = new Mesh(new BoxGeometry(2, 2, 2));
  root.add(child);
  const first = worldBounds([root, child, root]);
  expect(first.min.toArray()).toEqual([-1, -1, -1]);
  const bounds = child.geometry.boundingBox;
  child.position.x = 10;
  expect(worldBounds([child]).max.x).toBe(11);
  expect(child.geometry.boundingBox).toBe(bounds);
  root.visible = false;
  expect(worldBounds([child]).isEmpty()).toBe(true);
});
