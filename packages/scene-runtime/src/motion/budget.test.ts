import { expect, it } from "vitest";
import { parseMotionPlan } from "./parse.js";
import { compileMotion } from "./compile.js";
import { MotionValueBudget } from "./budget.js";
it("bounds nested endpoint totals before copying legal individual arrays", () => {
  const values = Array<number>(50_000).fill(0),
    nested = Array<readonly number[]>(11).fill(values);
  const plan = {
    kind: "tween" as const,
    target: "path",
    property: "points",
    duration: 100,
    to: nested,
  };
  expect(() => parseMotionPlan(plan)).toThrow("aggregate budget");
  expect(() => compileMotion(plan)).toThrow("aggregate budget");
});
it("shares a byte budget across endpoints, baselines and multibyte strings", () => {
  const text = "🙂".repeat(1000),
    data = Array<string>(1100).fill(text);
  const budget = new MotionValueBudget();
  expect(() => {
    budget.consume(data);
  }).toThrow("byte budget");
  const scalar = Array<number>(50_000).fill(0),
    baseline = Object.fromEntries(
      Array.from({ length: 7 }, (_, i) => [String(i), { points: scalar }]),
    );
  const plan = {
    kind: "tween" as const,
    target: "path",
    property: "points",
    duration: 100,
    from: scalar,
    to: Array<number>(50_000).fill(1),
  };
  expect(() => compileMotion(plan, baseline)).not.toThrow();
  expect(() => compileMotion({ ...plan, to: [scalar, scalar, scalar, scalar] }, baseline)).toThrow(
    "budget",
  );
});

it("counts baseline containers and identities before cloning", () => {
  const plan = { kind: "pause" as const, duration: 10 };
  expect(() => compileMotion(plan, { ["a".repeat(201)]: { x: 0 } })).toThrow("identity");
  expect(() =>
    compileMotion(
      plan,
      Object.fromEntries(Array.from({ length: 4097 }, (_, i) => [String(i), {}])),
    ),
  ).toThrow("target budget");
  expect(() =>
    compileMotion(plan, {
      a: Object.fromEntries(Array.from({ length: 65 }, (_, i) => [String(i), 0])),
    }),
  ).toThrow("property budget");
});
