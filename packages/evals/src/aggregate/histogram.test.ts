import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createHistogram, type Histogram } from "./histogram";

const positives = fc.array(fc.double({ min: 1, max: 1_000_000, noNaN: true }), { minLength: 1, maxLength: 200 });

function fill(values: readonly number[]): Histogram {
  const histogram = createHistogram();
  for (const value of values) {
    histogram.record(value);
  }
  return histogram;
}

function exactQuantile(values: readonly number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil(q * sorted.length));
  return sorted[rank - 1] ?? Number.NaN;
}

describe("createHistogram", () => {
  it("is empty with undefined quantiles", () => {
    const histogram = createHistogram();
    expect(histogram.count).toBe(0);
    expect(histogram.quantile(0.5)).toBeUndefined();
  });

  it("counts every recorded value", () => {
    fc.assert(
      fc.property(positives, (values) => {
        expect(fill(values).count).toBe(values.length);
      }),
    );
  });

  it("keeps p50 <= p95 <= p100", () => {
    fc.assert(
      fc.property(positives, (values) => {
        const histogram = fill(values);
        const p50 = histogram.quantile(0.5) ?? Number.NaN;
        const p95 = histogram.quantile(0.95) ?? Number.NaN;
        const p100 = histogram.quantile(1) ?? Number.NaN;
        expect(p50).toBeLessThanOrEqual(p95);
        expect(p95).toBeLessThanOrEqual(p100);
      }),
    );
  });

  it("is monotone in q", () => {
    fc.assert(
      fc.property(positives, fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (values, a, b) => {
        const histogram = fill(values);
        const [lo, hi] = a <= b ? [a, b] : [b, a];
        expect(histogram.quantile(lo) ?? Number.NaN).toBeLessThanOrEqual(histogram.quantile(hi) ?? Number.NaN);
      }),
    );
  });

});

describe("histogram accuracy", () => {
  it.each([0.5, 0.95])("p%s is the exact quantile's bucket upper bound (within 5 percent)", (q) => {
    fc.assert(
      fc.property(positives, (values) => {
        const approx = fill(values).quantile(q) ?? Number.NaN;
        const exact = exactQuantile(values, q);
        expect(approx).toBeGreaterThanOrEqual(exact * (1 - 1e-9));
        expect(approx).toBeLessThanOrEqual(exact * 1.05 * (1 + 1e-9));
      }),
    );
  });

  it("is insensitive to insertion order", () => {
    fc.assert(
      fc.property(positives, (values) => {
        const forward = fill(values).quantile(0.95);
        const backward = fill([...values].reverse()).quantile(0.95);
        expect(forward).toBe(backward);
      }),
    );
  });

  it("puts zero and negative values in the zero bucket", () => {
    const histogram = fill([0, -5, 0]);
    expect(histogram.quantile(0.5)).toBe(0);
    expect(histogram.quantile(1)).toBe(0);
  });

  it("returns the single value's bucket for any q", () => {
    const histogram = fill([100]);
    expect(histogram.quantile(0)).toBe(histogram.quantile(1));
    expect(histogram.quantile(1) ?? 0).toBeGreaterThanOrEqual(100);
  });
});
