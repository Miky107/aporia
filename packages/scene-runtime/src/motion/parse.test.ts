import { expect, it } from "vitest";
import { parseMotionPlan, compileMotion } from "./index.js";
it("parses bounded wire plans and rejects invalid structure before scheduling", () => {
  const plan = {
    kind: "sequence",
    clips: [
      { kind: "marker", name: "start" },
      { kind: "pause", duration: 5 },
      {
        kind: "parallel",
        clips: [
          {
            kind: "tween",
            target: "p",
            property: "x",
            from: 0,
            to: 1,
            duration: 100,
            easing: "overshoot",
          },
          {
            kind: "tween",
            target: "q",
            property: "rotation",
            from: [0, 0, 0, 1],
            to: [0, 0, 1, 0],
            duration: 100,
            interpolation: "quaternion",
          },
        ],
      },
    ],
  };
  expect(compileMotion(parseMotionPlan(plan)).duration).toBe(105);
  for (const raw of [
    null,
    { kind: "bad" },
    { kind: "sequence" },
    { kind: "pause", duration: -1 },
    { kind: "marker", name: "" },
    { kind: "tween", target: "p", property: "x", to: Infinity, duration: 5 },
    { kind: "tween", target: "p", property: "x", to: 1, duration: 5, easing: "bad" },
    { kind: "tween", target: "p", property: "x", to: 1, duration: 5, interpolation: "bad" },
  ])
    expect(() => parseMotionPlan(raw)).toThrow();
  let deep: unknown = { kind: "pause", duration: 0 };
  for (let i = 0; i < 14; i++) deep = { kind: "sequence", clips: [deep] };
  expect(() => parseMotionPlan(deep)).toThrow("budget");
});
