import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Usage } from "../domain/usage.js";
import type { Pricing } from "../registry/catalog-schema.js";
import { computeCostMicroUsd } from "./pricing.js";

const pricing: Pricing = { currency: "USD", inputPerMTok: 3_000_000, outputPerMTok: 15_000_000, cacheReadPerMTok: 300_000, cacheWritePerMTok: 3_750_000 };
const usage = (i: [number, number, number], o: [number, number]): Usage => ({
  input: { noCache: i[0], cacheRead: i[1], cacheWrite: i[2] },
  output: { visible: o[0], reasoning: o[1] },
});

describe("computeCostMicroUsd", () => {
  it("computes micro-USD as tokens x micro-USD-per-MTok / 1e6", () => {
    expect(computeCostMicroUsd(pricing, usage([1000, 0, 0], [0, 0]))).toBe(3000);
    expect(computeCostMicroUsd(pricing, usage([0, 0, 0], [100, 0]))).toBe(1500);
  });

  it("bills reasoning tokens at the output price", () => {
    expect(computeCostMicroUsd(pricing, usage([0, 0, 0], [10, 90]))).toBe(1500);
  });

  it("bills cache read and write at their own prices", () => {
    expect(computeCostMicroUsd(pricing, usage([0, 1000, 0], [0, 0]))).toBe(300);
    expect(computeCostMicroUsd(pricing, usage([0, 0, 1000], [0, 0]))).toBe(3750);
  });

  it("rounds once at the end, to an integer", () => {
    // 0.3*1 + 0.3*1 = 0.6 -> 1, not 0+0
    expect(computeCostMicroUsd(pricing, usage([0, 2, 0], [0, 0]))).toBe(1);
    expect(computeCostMicroUsd(pricing, usage([0, 1, 0], [0, 0]))).toBe(0);
    expect(computeCostMicroUsd(pricing, usage([0, 5, 0], [0, 0]))).toBe(2); // 1.5 rounds half up
  });

  it("treats null prices as free", () => {
    const free: Pricing = { currency: "USD", inputPerMTok: null, outputPerMTok: null, cacheReadPerMTok: null, cacheWritePerMTok: null };
    expect(computeCostMicroUsd(free, usage([1e6, 1e6, 1e6], [1e6, 1e6]))).toBe(0);
  });

  it("prefers a provider-reported cost, rounded", () => {
    expect(computeCostMicroUsd(pricing, usage([1000, 0, 0], [0, 0]), 12.4)).toBe(12);
    expect(computeCostMicroUsd(pricing, usage([1000, 0, 0], [0, 0]), 0)).toBe(0);
  });

  it("always returns a non-negative safe integer (property)", () => {
    const tok = fc.nat(5_000_000);
    fc.assert(
      fc.property(fc.tuple(tok, tok, tok, tok, tok), ([a, b, c, d, e]) => {
        const cost = computeCostMicroUsd(pricing, usage([a, b, c], [d, e]));
        expect(Number.isInteger(cost)).toBe(true);
        expect(cost).toBeGreaterThanOrEqual(0);
      }),
    );
  });

  it("is monotonic in each token count (property)", () => {
    fc.assert(
      fc.property(fc.nat(1_000_000), fc.nat(1_000_000), fc.nat(1_000_000), (base, extra, out) => {
        const lo = computeCostMicroUsd(pricing, usage([base, 0, 0], [out, 0]));
        const hi = computeCostMicroUsd(pricing, usage([base + extra, 0, 0], [out, 0]));
        expect(hi).toBeGreaterThanOrEqual(lo);
      }),
    );
  });
});
