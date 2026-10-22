import { Vector3 } from "three";
import { expect, test } from "vitest";
import { localMatrix } from "./transform.js";
import type { ResolvedTransform } from "./types.js";

const at = (over: Partial<ResolvedTransform>): ResolvedTransform => ({
  position: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  pivot: [0, 0, 0],
  ...over,
});

const mapped = (t: ResolvedTransform, p: Vector3): Vector3 =>
  p.clone().applyMatrix4(localMatrix(t));

test("a plain position translates the object's origin", () => {
  expect(mapped(at({ position: [1, 2, 3] }), new Vector3()).toArray()).toEqual([1, 2, 3]);
});

test("a turn about the origin swings the placement around the pivot", () => {
  const point = mapped(
    at({ position: [0, -1.5, 0], rotation: [0, 0, Math.PI / 2] }),
    new Vector3(),
  );
  expect(point.x).toBeCloseTo(1.5);
  expect(point.y).toBeCloseTo(0);
});

test("with the pivot at the position, the origin stays put and a point turns about it", () => {
  const t = at({ position: [1, 0, 0], pivot: [1, 0, 0], rotation: [0, 0, Math.PI / 2] });
  const origin = mapped(t, new Vector3());
  expect(origin.x).toBeCloseTo(1);
  expect(origin.y).toBeCloseTo(0);
  const turned = mapped(t, new Vector3(1, 0, 0));
  expect(turned.x).toBeCloseTo(1);
  expect(turned.y).toBeCloseTo(1);
});
