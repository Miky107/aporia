import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Texture } from "three";
import { expect, test, vi } from "vitest";
import { disposeMaterial, disposeObject } from "./dispose.js";

test("disposing a material also disposes the textures it holds", () => {
  const texture = new Texture();
  const material = new MeshBasicMaterial({ map: texture });
  const spy = vi.spyOn(texture, "dispose");
  disposeMaterial(material);
  expect(spy).toHaveBeenCalledTimes(1);
});

test("disposing an object frees its geometry and materials, and is safe to repeat", () => {
  const geometry = new BoxGeometry();
  const material = new MeshBasicMaterial();
  const group = new Group();
  group.add(new Mesh(geometry, material));
  const geometrySpy = vi.spyOn(geometry, "dispose");
  const materialSpy = vi.spyOn(material, "dispose");
  disposeObject(group);
  disposeObject(group);
  expect(geometrySpy).toHaveBeenCalledTimes(1);
  expect(materialSpy).toHaveBeenCalledTimes(1);
});

test("an object with several materials frees each of them", () => {
  const first = new MeshBasicMaterial();
  const second = new MeshBasicMaterial();
  const spies = [vi.spyOn(first, "dispose"), vi.spyOn(second, "dispose")];
  disposeObject(new Mesh(new BoxGeometry(), [first, second]));
  spies.forEach((spy) => {
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
