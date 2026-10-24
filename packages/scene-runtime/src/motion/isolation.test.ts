import { expect, it } from "vitest";
import {
  compileMotion,
  sampleMotion,
  motionCursor,
  tween,
  sequence,
  wait,
  createMotion,
} from "./index.js";

it("never exposes mutable compiler geometry or held cursor snapshots", () => {
  const compiled = compileMotion(
    sequence(wait(100), tween({ target: "a", property: "x", to: 2, duration: 100 })),
    { a: { x: 1, points: [0, 1] }, untouched: { points: [2, 3] } },
  );
  const sample = sampleMotion(compiled, 0);
  expect(() => {
    (sample.a?.points as number[])[0] = 99;
  }).toThrow();
  expect(() => {
    (sample.untouched?.points as number[])[0] = 99;
  }).toThrow();
  expect(sampleMotion(compiled, 0).a?.points).toEqual([0, 1]);
  const cursor = motionCursor(compiled),
    before = cursor.sample(0);
  expect(() => {
    Object.assign(before.a ?? {}, { x: 99 });
  }).toThrow();
  expect(cursor.sample(50).a?.x).toBe(1);
  expect(cursor.sample(150).a?.x).toBe(1.5);
  expect(before.a?.x).toBe(1);
});
it("keeps prototype-shaped ids identical in pure and incremental samples", () => {
  const c = compileMotion(
    tween({ target: "__proto__", property: "x", from: 0, to: 10, duration: 100, easing: "linear" }),
  );
  const cursor = motionCursor(c);
  cursor.sample(0);
  expect(cursor.sample(50)).toEqual(sampleMotion(c, 50));
  expect(cursor.sample(100)["__proto__"]?.x).toBe(10);
  expect(Object.prototype).not.toHaveProperty("x");
});
it("refuses non-finite interpolated poses instead of publishing overflow", () => {
  const c = compileMotion(
    tween({ target: "a", property: "x", from: 0, to: 1.7e308, duration: 100, easing: "overshoot" }),
  );
  expect(() => sampleMotion(c, 50)).toThrow("non-finite");
  expect(() => compileMotion(wait(1), { unused: { x: Infinity } })).toThrow("baseline");
});
it("cannot restart a child while its owner is offscreen", () => {
  const pending = new Set<() => void>();
  const owner = createMotion({
    now: () => 0,
    request: (cb) => {
      pending.add(cb);
      return cb;
    },
    cancel: (id) => {
      pending.delete(id as () => void);
    },
  });
  const t = owner.timeline({ duration: 100, apply: () => undefined });
  t.play();
  owner.pause();
  t.resume();
  expect(pending.size).toBe(0);
  owner.resume();
  expect(pending.size).toBe(1);
  owner.dispose();
  expect(pending.size).toBe(0);
});
