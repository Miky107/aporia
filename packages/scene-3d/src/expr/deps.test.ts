import { expect, test } from "vitest";
import { walkObjects } from "../scene/resolve.js";
import { SPEC } from "../test-fixtures.js";
import { affectedPaths, buildDependencyIndex, changedNames } from "./deps.js";

const index = buildDependencyIndex(walkObjects(SPEC));

test("each scope name maps to the objects whose expressions read it", () => {
  expect(index.get("flexion")).toEqual(["objects[1]", "objects[2]"]);
  expect(index.get("force")).toEqual(["objects[3]"]);
  expect(index.get("k")).toEqual(["objects[13]"]);
});

test("names inside text, ids and children are not expressions", () => {
  expect(index.has("Femur")).toBe(false);
  expect(index.has("Tag")).toBe(false);
});

test("changedNames lists keys that differ or exist on one side only", () => {
  expect(changedNames({ a: 1, b: 2 }, { a: 1, b: 3, c: 4 })).toEqual(["b", "c"]);
  expect(changedNames({ a: 1 }, { a: 1 })).toEqual([]);
});

test("affectedPaths returns each reading object once, and nothing for unknown names", () => {
  expect(affectedPaths(index, ["flexion", "flexion", "missing"])).toEqual([
    "objects[1]",
    "objects[2]",
  ]);
  expect(affectedPaths(index, [])).toEqual([]);
});
