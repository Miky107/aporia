import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  Texture,
} from "three";
import { expect, it, vi } from "vitest";
import { retainGeometry } from "./retain-geometry.js";
import { createGraph, updateGraph, disposeGraph } from "./graph.js";
import { LIGHT_THEME } from "../materials/resolve.js";
it("retains mesh, geometry, attribute, index and material identities while updating the actual data", () => {
  const graph = createGraph(
    { objects: [{ id: "box", shape: "box", size: ["$size", 1, 1] }] },
    { size: 1 },
    LIGHT_THEME,
  );
  const entry = graph.byId.get("box");
  if (!entry) throw new Error("Missing box");
  const mesh = entry.content as Mesh,
    geometry = mesh.geometry,
    positions = geometry.getAttribute("position"),
    normals = geometry.getAttribute("normal"),
    index = geometry.index,
    material = mesh.material;
  geometry.computeBoundingBox();
  const values = [...positions.array];
  updateGraph(graph, { size: 3 });
  expect(entry.content).toBe(mesh);
  expect(mesh.geometry).toBe(geometry);
  expect(geometry.getAttribute("position")).toBe(positions);
  expect(geometry.getAttribute("normal")).toBe(normals);
  expect(geometry.index).toBe(index);
  expect(mesh.material).toBe(material);
  expect([...positions.array]).not.toEqual(values);
  expect(geometry.boundingBox).toBeNull();
  geometry.computeBoundingBox();
  expect(geometry.boundingBox?.max.x).toBeCloseTo(1.5);
  const geometryDispose = vi.spyOn(geometry, "dispose");
  const materialDispose = vi.spyOn(
    Array.isArray(material) ? (material[0] as MeshBasicMaterial) : material,
    "dispose",
  );
  disposeGraph(graph);
  disposeGraph(graph);
  expect(geometryDispose).toHaveBeenCalledOnce();
  expect(materialDispose).toHaveBeenCalledOnce();
});
it("refuses incompatible topology atomically and replaces actual graph content when topology changes", () => {
  const a = new Mesh(new BoxGeometry(), new MeshBasicMaterial()),
    b = new Mesh(new SphereGeometry(), new MeshBasicMaterial());
  const before = [...a.geometry.getAttribute("position").array];
  expect(retainGeometry(a, b)).toBe(false);
  expect([...a.geometry.getAttribute("position").array]).toEqual(before);
  const graph = createGraph(
    { objects: [{ id: "arrow", shape: "arrow", from: [0, 0, 0], to: [0, "$length", 0] }] },
    { length: 1 },
    LIGHT_THEME,
  );
  const entry = graph.byId.get("arrow"),
    content = entry?.content;
  updateGraph(graph, { length: 0 });
  expect(entry?.content).not.toBe(content);
  expect(entry?.content.children).toHaveLength(0);
  disposeGraph(graph);
});
it("copies shared buffers once and refuses a shared material becoming distinct colors", () => {
  const a = new Group(),
    b = new Group(),
    geometry = new BoxGeometry(),
    fresh = new BoxGeometry(2, 2, 2);
  const ink = new MeshBasicMaterial(),
    next = new MeshBasicMaterial({ color: "red" });
  a.add(new Mesh(geometry, ink), new Mesh(geometry, ink));
  b.add(new Mesh(fresh, next), new Mesh(fresh, next));
  const positions = geometry.getAttribute("position") as BufferAttribute;
  const version = positions.version;
  expect(retainGeometry(a, b)).toBe(true);
  expect(positions.version).toBe(version + 1);
  const other = b.children[1] as Mesh;
  other.material = new MeshBasicMaterial({ color: "blue" });
  const original = ink.color.clone();
  expect(retainGeometry(a, b)).toBe(false);
  expect(ink.color.equals(original)).toBe(true);
  expect(ink.color.equals(new Color("red"))).toBe(true);
});
it("refuses texture ownership transfer, changed attributes and unpaired child trees", () => {
  const a = new Mesh(new BoxGeometry(), new MeshBasicMaterial()),
    b: Mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ map: new Texture() }));
  expect(retainGeometry(a, b)).toBe(false);
  b.material = new MeshBasicMaterial();
  b.geometry.setAttribute("extra", new Float32BufferAttribute([1, 2], 1));
  expect(retainGeometry(a, b)).toBe(false);
  const empty = new BufferGeometry();
  b.geometry = empty;
  expect(retainGeometry(a, b)).toBe(false);
  const root = new Group();
  root.add(a);
  expect(retainGeometry(root, new Group())).toBe(false);
});

it("refuses splitting shared attributes or overlapping typed-array views before writing", () => {
  for (const sharedAttribute of [true, false]) {
    const backing = new Float32Array([1, 2, 3, 4, 5, 6]);
    const attribute = new Float32BufferAttribute(backing, 3);
    const before = new Group(),
      after = new Group(),
      ink = new MeshBasicMaterial();
    const first = new BufferGeometry().setAttribute("position", attribute);
    const second = new BufferGeometry().setAttribute(
      "position",
      sharedAttribute ? attribute : new BufferAttribute(attribute.array.subarray(0), 3),
    );
    before.add(new Mesh(first, ink), new Mesh(second, ink));
    after.add(
      new Mesh(
        new BufferGeometry().setAttribute(
          "position",
          new Float32BufferAttribute([10, 20, 30, 40, 50, 60], 3),
        ),
        ink,
      ),
      new Mesh(
        new BufferGeometry().setAttribute(
          "position",
          new Float32BufferAttribute([70, 80, 90, 100, 110, 120], 3),
        ),
        ink,
      ),
    );
    expect(retainGeometry(before, after)).toBe(false);
    expect([...attribute.array]).toEqual([1, 2, 3, 4, 5, 6]);
  }
});
