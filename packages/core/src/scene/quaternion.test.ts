import { expect, it } from "vitest";
import { normalizeQuaternion } from "./quaternion.js";
it("normalizes the same rotation across extreme finite scales", () => {
  for (const scale of [1e-300, 1, 1e200, Number.MAX_VALUE]) {
    const q = normalizeQuaternion([scale, 0, 0, scale]);
    expect(Math.hypot(...q)).toBeCloseTo(1);
    expect(q[0]).toBeCloseTo(Math.SQRT1_2);
    expect(q[3]).toBeCloseTo(Math.SQRT1_2);
  }
  expect(normalizeQuaternion([1e308, 1e308, 1e308, 1e308])).toEqual([0.5, 0.5, 0.5, 0.5]);
  expect(() => normalizeQuaternion([0, 0, 0, 0])).toThrow("zero quaternion");
  expect(() => normalizeQuaternion([Infinity, 0, 0, 1])).toThrow("invalid quaternion");
});
