import { Group, Object3D, Sprite, Vector3 } from "three";
import { expect, test } from "vitest";
import { createKit } from "../render/materials.js";
import { LIGHT_THEME } from "../materials/resolve.js";
import { flatten, resolveSpec } from "../scene/resolve.js";
import { SCOPE, SPEC } from "../test-fixtures.js";
import {
  ATOM_SCALE,
  ELEMENTS,
  UNKNOWN_ELEMENT,
  atomRadius,
  elementLook,
} from "../molecule/elements.js";
import { perpendicular } from "./molecule.js";
import { BUILDERS, buildContent } from "./build.js";
import { buildLabel } from "./label.js";
import { alignY, arrowProportions, pointsGeometry, tubeGeometry } from "./paths.js";
import { estimateVertices, sphereRings, tubeSegments } from "./tessellation.js";
import { positive } from "./solids.js";

test("every object of the sample spec builds its content", () => {
  flatten(resolveSpec(SPEC, SCOPE)).forEach((node) => {
    const kit = createKit(node.look.material, LIGHT_THEME, node.look.opacity);
    expect(buildContent(node.shape, node.geometry, kit)).toBeInstanceOf(Object3D);
    kit.dispose();
  });
});

test("the vertex estimate is positive for every drawn shape", () => {
  flatten(resolveSpec(SPEC, SCOPE))
    .filter((node) => node.shape !== "group")
    .forEach((node) => {
      expect(estimateVertices(node.shape, node.geometry)).toBeGreaterThan(0);
    });
  expect(Object.keys(BUILDERS)).toHaveLength(17);
});

test("a molecule builds one sphere per atom and one cylinder per bond", () => {
  const h2o = flatten(resolveSpec(SPEC, SCOPE)).find((n) => n.id === "h2o");
  if (!h2o) throw new Error("no molecule");
  const kit = createKit(h2o.look.material, LIGHT_THEME, 1);
  expect(buildContent(h2o.shape, h2o.geometry, kit).children.length).toBeGreaterThanOrEqual(5);
});

test("a label without a 2D canvas still builds a sprite that carries its text", () => {
  const kit = createKit("ink", LIGHT_THEME, 1);
  const sprite = buildLabel({ text: "Hi" }, kit);
  expect(sprite).toBeInstanceOf(Sprite);
  expect(sprite.userData["text"]).toBe("Hi");
});

test("helpers keep their documented values", () => {
  expect(positive(-2)).toBe(2);
  expect(positive(0)).toBeCloseTo(1e-4);
  expect(sphereRings(32)).toBe(24);
  expect(tubeSegments(2)).toBeGreaterThan(0);
  expect(
    alignY(new Vector3(1, 0, 0))
      .clone()
      .invert()
      .length(),
  ).toBeCloseTo(1);
  const up = new Vector3(0, 1, 0).applyQuaternion(alignY(new Vector3(1, 0, 0)));
  expect(up.x).toBeCloseTo(1);
  expect(arrowProportions(10, 0.1).head).toBeLessThan(10);
  expect(
    pointsGeometry([
      [0, 0, 0],
      [1, 1, 1],
    ]).attributes["position"]?.count,
  ).toBe(2);
  expect(
    tubeGeometry(
      [
        [0, 0, 0],
        [1, 0, 0],
      ],
      0.1,
    ).attributes["position"]?.count,
  ).toBeGreaterThan(0);
});

test("perpendicular is unit length and orthogonal to its input", () => {
  const dir = new Vector3(1, 2, 3).normalize();
  const side = perpendicular(dir);
  expect(side.length()).toBeCloseTo(1);
  expect(side.dot(dir)).toBeCloseTo(0);
});

test("element looks fall back to the unknown element and scale the atom radius", () => {
  expect(elementLook("Xx")).toBe(UNKNOWN_ELEMENT);
  expect(elementLook("O")).toBe(ELEMENTS["O"]);
  expect(atomRadius("Xx")).toBeCloseTo(UNKNOWN_ELEMENT.radius * ATOM_SCALE);
  expect(atomRadius("Xx", 2)).toBeCloseTo(UNKNOWN_ELEMENT.radius * ATOM_SCALE * 2);
});

test("a group builds an empty holder", () => {
  const group = flatten(resolveSpec(SPEC, SCOPE)).find((n) => n.id === "group");
  if (!group) throw new Error("no group");
  const kit = createKit(undefined, LIGHT_THEME, 1);
  expect(buildContent(group.shape, group.geometry, kit)).toBeInstanceOf(Group);
});
