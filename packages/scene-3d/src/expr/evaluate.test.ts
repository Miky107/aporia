import { expect, test } from "vitest";
import {
  compiled,
  evalInt,
  evalNum,
  evalVec2,
  evalVec2List,
  evalVec3,
  evalVec3List,
  runSource,
  Space3dExprError,
  type EvalCtx,
} from "./evaluate.js";

const ctx: EvalCtx = { scope: { k: 2 } };
const BOUNDS = { fallback: 5, range: [2, 10] } as const;

test("a number field takes its literal, its expression, or the fallback when absent", () => {
  expect(evalNum(undefined, 7, ctx, "p")).toBe(7);
  expect(evalNum(3, 0, ctx, "p")).toBe(3);
  expect(evalNum("$k * 4", 0, ctx, "p")).toBe(8);
});

test("a bad expression throws a path-tagged error", () => {
  expect(() => evalNum("1 +", 0, ctx, "objects[0].radius")).toThrow(Space3dExprError);
});

test("locals shadow the scope inside one evaluation", () => {
  expect(runSource("x * k", { scope: { k: 2 }, locals: { x: 3 } }, "p")).toBe(6);
});

test("vectors evaluate each component and fall back as a whole", () => {
  expect(evalVec3(undefined, [1, 2, 3], ctx, "p")).toEqual([1, 2, 3]);
  expect(evalVec3(["$k", 0, 1], [0, 0, 0], ctx, "p")).toEqual([2, 0, 1]);
  expect(evalVec2(undefined, [1, 1], ctx, "p")).toEqual([1, 1]);
  expect(evalVec2(["$k", 4], [0, 0], ctx, "p")).toEqual([2, 4]);
});

test("lists of vectors evaluate every entry", () => {
  expect(
    evalVec3List(
      [
        [0, 0, 0],
        ["$k", 1, 0],
      ],
      ctx,
      "p",
    ),
  ).toEqual([
    [0, 0, 0],
    [2, 1, 0],
  ]);
  expect(evalVec2List([["$k", 1]], ctx, "p")).toEqual([[2, 1]]);
  expect(evalVec3List(undefined, ctx, "p")).toEqual([]);
});

test("integers take the fallback when absent and clamp to their range", () => {
  expect(evalInt(undefined, BOUNDS, ctx, "p")).toBe(5);
  expect(evalInt(1000, BOUNDS, ctx, "p")).toBe(10);
  expect(evalInt(0, BOUNDS, ctx, "p")).toBe(2);
});

test("compiled expressions are cached per source", () => {
  expect(compiled("1 + 1", "p")).toBe(compiled("1 + 1", "p"));
});
