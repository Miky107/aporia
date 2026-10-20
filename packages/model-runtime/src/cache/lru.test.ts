import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Lru } from "./lru.js";

describe("Lru", () => {
  it("stores and retrieves values", () => {
    const lru = new Lru<string, number>(2);
    lru.set("a", 1);
    expect(lru.get("a")).toBe(1);
    expect(lru.get("zz")).toBeUndefined();
    expect(lru.size).toBe(1);
  });

  it("evicts the least recently inserted entry beyond capacity", () => {
    const lru = new Lru<string, number>(2);
    lru.set("a", 1);
    lru.set("b", 2);
    lru.set("c", 3);
    expect(lru.get("a")).toBeUndefined();
    expect(lru.get("b")).toBe(2);
    expect(lru.get("c")).toBe(3);
    expect(lru.size).toBe(2);
  });

  it("a get refreshes recency", () => {
    const lru = new Lru<string, number>(2);
    lru.set("a", 1);
    lru.set("b", 2);
    lru.get("a");
    lru.set("c", 3);
    expect(lru.get("b")).toBeUndefined();
    expect(lru.get("a")).toBe(1);
  });

  it("overwriting a key refreshes it and does not grow the cache", () => {
    const lru = new Lru<string, number>(2);
    lru.set("a", 1);
    lru.set("b", 2);
    lru.set("a", 10);
    lru.set("c", 3);
    expect(lru.size).toBe(2);
    expect(lru.get("a")).toBe(10);
    expect(lru.get("b")).toBeUndefined();
  });

  it("capacity 1 keeps only the latest key", () => {
    const lru = new Lru<number, string>(1);
    lru.set(1, "x");
    lru.set(2, "y");
    expect(lru.get(1)).toBeUndefined();
    expect(lru.get(2)).toBe("y");
  });

});

describe("Lru model-based", () => {
  it("matches a reference model and never exceeds capacity (property)", () => {
    const op = fc.tuple(fc.constantFrom("get", "set"), fc.integer({ min: 0, max: 6 }));
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4 }), fc.array(op, { maxLength: 60 }), (cap, ops) => {
        const lru = new Lru<number, number>(cap);
        const model: [number, number][] = [];
        ops.forEach(([kind, key], n) => {
          const idx = model.findIndex(([k]) => k === key);
          if (kind === "set") {
            if (idx >= 0) model.splice(idx, 1);
            model.push([key, n]);
            if (model.length > cap) model.shift();
            lru.set(key, n);
          } else {
            const hit = idx >= 0 ? model.splice(idx, 1)[0] : undefined;
            if (hit) model.push(hit);
            expect(lru.get(key)).toBe(hit?.[1]);
          }
          expect(lru.size).toBe(model.length);
          expect(lru.size).toBeLessThanOrEqual(cap);
        });
      }),
    );
  });
});
