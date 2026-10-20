import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BoundSpecSchema, describeBound, satisfies, toBound } from "./bound";
import type { Bound, Op } from "./types";

function bound(op: Op, value: number, tolerance = 0): Bound {
  return { op, value, tolerance };
}

describe("toBound", () => {
  it("defaults bare numbers to >= and to <= for _max metrics", () => {
    expect(toBound("overall", 0.9)).toEqual(bound(">=", 0.9));
    expect(toBound("latency_p95_ms_max", 500)).toEqual(bound("<=", 500));
  });

  it("keeps explicit ops and defaults tolerance to 0", () => {
    expect(toBound("m", { op: "==", value: 2 })).toEqual(bound("==", 2));
    expect(toBound("m", { op: "within", value: 1, tolerance: 0.5 })).toEqual(bound("within", 1, 0.5));
  });
});

describe("BoundSpecSchema", () => {
  it("accepts numbers and op objects, rejects bad ops, negative tolerance and extras", () => {
    expect(BoundSpecSchema.safeParse(1).success).toBe(true);
    expect(BoundSpecSchema.safeParse({ op: "<=", value: 1 }).success).toBe(true);
    expect(BoundSpecSchema.safeParse({ op: "<", value: 1 }).success).toBe(false);
    expect(BoundSpecSchema.safeParse({ op: "within", value: 1, tolerance: -1 }).success).toBe(false);
    expect(BoundSpecSchema.safeParse({ op: "==", value: 1, extra: true }).success).toBe(false);
  });
});

describe("satisfies", () => {
  it("applies >=", () => {
    expect(satisfies(0.9, bound(">=", 0.9))).toBe(true);
    expect(satisfies(0.89, bound(">=", 0.9))).toBe(false);
  });

  it("applies <=", () => {
    expect(satisfies(5, bound("<=", 5))).toBe(true);
    expect(satisfies(5.1, bound("<=", 5))).toBe(false);
  });

  it("applies ==", () => {
    expect(satisfies(3, bound("==", 3))).toBe(true);
    expect(satisfies(3.01, bound("==", 3))).toBe(false);
  });

  it("applies within with tolerance", () => {
    expect(satisfies(1.4, bound("within", 1, 0.5))).toBe(true);
    expect(satisfies(0.5, bound("within", 1, 0.5))).toBe(true);
    expect(satisfies(1.6, bound("within", 1, 0.5))).toBe(false);
  });

  it("absorbs floating point noise", () => {
    expect(satisfies(23 / 25, bound(">=", 0.92))).toBe(true);
    expect(satisfies(0.1 + 0.2, bound("==", 0.3))).toBe(true);
  });

  it("is consistent: == implies >= and <=", () => {
    fc.assert(
      fc.property(fc.double({ min: -1e6, max: 1e6, noNaN: true }), (value) => {
        expect(satisfies(value, bound("==", value))).toBe(true);
        expect(satisfies(value, bound(">=", value))).toBe(true);
        expect(satisfies(value, bound("<=", value))).toBe(true);
      }),
    );
  });
});

describe("describeBound", () => {
  it("renders plain ops and within", () => {
    expect(describeBound(bound(">=", 0.9))).toBe(">= 0.9");
    expect(describeBound(bound("within", 1, 0.5))).toBe("within 1 +/- 0.5");
  });
});
