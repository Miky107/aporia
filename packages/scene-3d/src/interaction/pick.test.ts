import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector2 } from "three";
import { expect, test } from "vitest";
import { idOf, isShown, pickAt, toNdc } from "./pick.js";

function tagged(id: string, pick: boolean, size = 1): Mesh {
  const mesh = new Mesh(new BoxGeometry(size, size, size), new MeshBasicMaterial());
  mesh.userData["space3dId"] = id;
  mesh.userData["space3dPick"] = pick;
  return mesh;
}

test("idOf finds the nearest tagged pickable ancestor, and nothing for untagged or hidden tags", () => {
  const holder = tagged("femur", true);
  const child = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  holder.add(child);
  expect(idOf(child)).toBe("femur");
  expect(idOf(null)).toBeUndefined();
  expect(idOf(tagged("ghost", false))).toBeUndefined();
  const excluded = tagged("helper", false);
  holder.add(excluded);
  expect(idOf(excluded)).toBeUndefined();
});

test("isShown is false when the object or any ancestor is hidden", () => {
  const parent = new Group();
  const child = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  parent.add(child);
  expect(isShown(child)).toBe(true);
  parent.visible = false;
  expect(isShown(child)).toBe(false);
});

test("toNdc maps the rect's corners to the normalised device corners", () => {
  const rect = { left: 0, top: 0, width: 100, height: 50 };
  expect(toNdc(0, 0, rect)).toEqual(new Vector2(-1, 1));
  expect(toNdc(100, 50, rect)).toEqual(new Vector2(1, -1));
  expect(toNdc(50, 25, rect)).toEqual(new Vector2(0, 0));
});

test("pickAt returns the id under the pointer, skipping hidden and non-pickable objects", () => {
  const root = new Group();
  const cube = tagged("cube", true);
  root.add(cube);
  root.add(tagged("ghost", false, 0.2));
  const camera = new PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 5);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  expect(pickAt(new Vector2(0, 0), camera, root)).toBe("cube");
  expect(pickAt(new Vector2(0.9, 0.9), camera, root)).toBeUndefined();
  cube.visible = false;
  expect(pickAt(new Vector2(0, 0), camera, root)).toBeUndefined();
});
