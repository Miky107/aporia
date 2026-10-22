import { expect, test } from "vitest";
import { Space3dExprError } from "../expr/evaluate.js";
import { SCOPE, SPEC } from "../test-fixtures.js";
import { childPath, flatten, resolveSpec, walkObjects } from "./resolve.js";

const flat = flatten(resolveSpec(SPEC, SCOPE));
const find = (id: string) => flat.find((n) => n.id === id);

test("top-level objects and their children flatten in tree order", () => {
  expect(resolveSpec(SPEC, SCOPE)).toHaveLength(18);
  expect(flat).toHaveLength(19);
  expect(find("child")?.path).toBe("objects[17].children[0]");
  expect(walkObjects(SPEC)).toHaveLength(19);
});

test("expressions read the scope into numbers", () => {
  expect(find("tibia")?.transform.rotation[2]).toBeCloseTo(Math.PI / 6);
  expect(find("tibia")?.transform.pivot).toEqual([0, 0, 0]);
  expect(find("f")?.geometry).toMatchObject({ to: [0, 2, 0] });
});

test("visibility, material and label come from the spec", () => {
  expect(find("cube")?.look.visible).toBe(false);
  expect(find("femur")?.look.material).toBe("bone");
  expect(find("femur")?.label).toBe("Femur");
  expect(find("tag")?.geometry).toEqual({ text: "Tag" });
});

test("an absent material stays undefined for the material default to apply", () => {
  const [node] = resolveSpec({ objects: [{ id: "x", shape: "box" }] }, {});
  expect(node?.look.material).toBeUndefined();
});

test("an empty spec resolves to nothing", () => {
  expect(resolveSpec({}, {})).toEqual([]);
});

test("a bad expression throws a path-tagged error", () => {
  const broken = { objects: [{ id: "x", shape: "box" as const, size: ["1 +", 1, 1] }] };
  expect(() => resolveSpec(broken, {})).toThrow(Space3dExprError);
});

test("childPath extends a spec path with the child index", () => {
  expect(childPath("objects[2]", 0)).toBe("objects[2].children[0]");
});
