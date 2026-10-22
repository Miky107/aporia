import { expect, test } from "vitest";
import type { Scope } from "../api.js";
import { SCOPE, SPEC } from "../test-fixtures.js";
import { resolveSpec, flatten } from "./resolve.js";
import { hasWork, planUpdate } from "./diff.js";
import type { OwnNode } from "./types.js";

function nodeOf(scope: Scope, id: string): OwnNode {
  const found = flatten(resolveSpec(SPEC, scope)).find((n) => n.id === id);
  if (!found) throw new Error(`no node ${id}`);
  return found;
}

test("an unchanged object needs no work", () => {
  const plan = planUpdate(nodeOf(SCOPE, "tibia"), nodeOf(SCOPE, "tibia"));
  expect(hasWork(plan)).toBe(false);
});

test("a new angle moves the object without rebuilding it", () => {
  const plan = planUpdate(nodeOf(SCOPE, "tibia"), nodeOf({ ...SCOPE, flexion: 0 }, "tibia"));
  expect(plan).toEqual({ transform: true, look: false, geometry: false });
  expect(hasWork(plan)).toBe(true);
});

test("a new arrow end rebuilds the geometry", () => {
  const plan = planUpdate(nodeOf(SCOPE, "f"), nodeOf({ ...SCOPE, force: 5 }, "f"));
  expect(plan).toEqual({ transform: false, look: false, geometry: true });
});
