import { describe, expect, it } from "vitest";
import { createRandom, hashSeed, shuffled } from "./prng";

const draws = (count: number, seed: number): number[] => {
  const random = createRandom(seed);
  return Array.from({ length: count }, () => random.next());
};

describe("createRandom", () => {
  it("gives the same stream for the same seed", () => {
    expect(draws(20, 42)).toEqual(draws(20, 42));
  });

  it("gives different streams for different seeds", () => {
    expect(draws(5, 1)).not.toEqual(draws(5, 2));
  });

  it("keeps next() in [0, 1) and int() in [0, n)", () => {
    const random = createRandom(7);
    for (let i = 0; i < 200; i += 1) {
      const value = random.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      const integer = random.int(5);
      expect(Number.isInteger(integer)).toBe(true);
      expect(integer).toBeGreaterThanOrEqual(0);
      expect(integer).toBeLessThan(5);
    }
  });

  it("chance is never true at 0 and always true at 1", () => {
    const random = createRandom(3);
    for (let i = 0; i < 50; i += 1) {
      expect(random.chance(0)).toBe(false);
      expect(random.chance(1)).toBe(true);
    }
  });

  it("picks an item of the list, and refuses an empty list", () => {
    const random = createRandom(11);
    expect(["a", "b", "c"]).toContain(random.pick(["a", "b", "c"]));
    expect(() => random.pick([])).toThrow("pick from an empty list");
  });
});

describe("hashSeed", () => {
  it("is stable for the same parts", () => {
    expect(hashSeed(1, "level")).toBe(hashSeed(1, "level"));
  });

  it("separates named streams and seeds", () => {
    expect(hashSeed(1, "level")).not.toBe(hashSeed(1, "mode"));
    expect(hashSeed(1, "level")).not.toBe(hashSeed(2, "level"));
  });
});

describe("shuffled", () => {
  it("returns a permutation and leaves the input untouched", () => {
    const items = [1, 2, 3, 4, 5];
    const out = shuffled(items, createRandom(9));
    expect([...out].sort((a, b) => a - b)).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5]);
  });

  it("is the same for the same random stream", () => {
    expect(shuffled(["x", "y", "z"], createRandom(4))).toEqual(
      shuffled(["x", "y", "z"], createRandom(4)),
    );
  });
});
