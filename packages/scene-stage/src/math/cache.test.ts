import { expect, it } from "vitest";
import { GraphicCache } from "./cache.js";
const value = { kind: "contour", key: "viewport", paths: [] } as const;
it("shares a bounded LRU allowance across reusable geometry and counts replacements once", () => {
  const cache = new GraphicCache(100),
    a = {},
    b = {},
    c = {};
  cache.set(a, value, 40);
  cache.set(b, value, 40);
  expect(cache.get(a)).toBe(value);
  cache.set(c, value, 40);
  expect(cache.get(b)).toBeUndefined();
  cache.set(a, value, 60);
  expect(cache.usage()).toEqual({ bytes: 100, entries: 2, limit: 100 });
  expect(() => {
    cache.set({}, value, 101);
  }).toThrow("budget");
  expect(cache.usage().bytes).toBe(100);
  cache.clear();
  expect(cache.usage().bytes).toBe(0);
});
