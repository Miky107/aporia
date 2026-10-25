import { deform } from "./deform.js";
import { compileStage } from "../compile.js";
import type { StageContext } from "../types.js";
import { expect, it, vi } from "vitest";
import { parsePath, correspond, pathString, pathLength, type Subpath } from "./paths.js";
it("bounds curve sampling before expansion and correspondence totals across subpaths", () => {
  expect(() => parsePath("M0 0" + "Q1 2 3 4".repeat(100), 4096)).toThrow("point budget");
  expect(() => parsePath("M0 0L1 1", 1.5)).toThrow("sampling budget");
  const shape = {
    closed: false,
    points: [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ],
  };
  expect(() =>
    correspond(Array<Subpath>(20).fill(shape), Array<Subpath>(20).fill(shape), 4096),
  ).toThrow("sampling budget");
});
it("only memoizes frozen paths, so mutable programmatic geometry stays live", () => {
  const point = { x: 1, y: 1 },
    path = { closed: false, points: [{ x: 0, y: 0 }, point] },
    paths = [path];
  expect(pathLength(paths)).toBeCloseTo(Math.sqrt(2));
  point.x = 4;
  expect(pathLength(paths)).toBeCloseTo(Math.sqrt(17));
  expect(pathString(paths)).toContain("4,1");
  const frozen = Object.freeze([
    Object.freeze({
      ...path,
      points: Object.freeze(path.points.map((p) => Object.freeze({ ...p }))),
    }),
  ]);
  expect(pathLength(frozen)).toBeCloseTo(Math.sqrt(17));
  expect(pathLength(frozen)).toBeCloseTo(Math.sqrt(17));
});

it("does not treat a frozen outer array as immutable point data", () => {
  const point = { x: 1, y: 0 },
    paths = Object.freeze([{ closed: false, points: [{ x: 0, y: 0 }, point] }]);
  expect(pathLength(paths)).toBe(1);
  point.x = 2;
  expect(pathLength(paths)).toBe(2);
  expect(() => parsePath("M0 0L1e999 1")).toThrow("non-finite");
});

it("stops nonlinear subdivision before allocating an oversized collection", () => {
  const stage = compileStage({
      nodes: [{ id: "path", kind: "path", deformation: ["x", "y"], resolution: 4096 }],
    }),
    node = stage.order[0];
  if (!node) throw new Error("missing path");
  const evaluate = vi.fn(
    (
      _source: string,
      _params: Readonly<Record<string, number>>,
      locals?: Readonly<Record<string, number>>,
    ) => locals?.["x"] ?? 0,
  );
  const paths = [
    ...Array<Subpath>(800).fill({ closed: false, points: [] }),
    ...Array<Subpath>(800).fill({
      closed: false,
      points: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
    }),
  ];
  expect(() => deform({ ...stage, evaluate }, node, paths, { params: {} } as StageContext)).toThrow(
    "point budget",
  );
  expect(evaluate.mock.calls.length).toBeLessThanOrEqual(100_000);
});
