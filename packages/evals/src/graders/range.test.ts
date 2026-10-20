import { describe, expect, it } from "vitest";
import { BoundsSchema, gradeRange } from "./range";

describe("gradeRange", () => {
  it("passes when the value is within both bounds, inclusive", () => {
    expect(gradeRange({ "confidence": { min: 0, max: 0.75 } }, { confidence: 0.75 }).pass).toBe(true);
    expect(gradeRange({ confidence: { min: 0.5, max: 1 } }, { confidence: 0.5 }).pass).toBe(true);
  });

  it("supports a one-sided bound", () => {
    expect(gradeRange({ confidence: { max: 0.75 } }, { confidence: 0.6 }).pass).toBe(true);
    expect(gradeRange({ confidence: { max: 0.75 } }, { confidence: 0.9 }).pass).toBe(false);
  });

  it("fails when the value is not a number", () => {
    const result = gradeRange({ confidence: { max: 1 } }, { confidence: "0.5" });
    expect(result.pass).toBe(false);
    expect(result.details).toContain('got "0.5"');
  });

  it("fails when the path is missing", () => {
    expect(gradeRange({ confidence: { max: 1 } }, {}).pass).toBe(false);
  });

  it("fails an empty bound object instead of passing it", () => {
    const result = gradeRange({ confidence: {} }, { confidence: 0.5 });
    expect(result.pass).toBe(false);
    expect(result.details).toContain("invalid range");
  });

  it("fails bounds with unknown keys", () => {
    expect(gradeRange({ confidence: { maximum: 1 } }, { confidence: 0.5 }).pass).toBe(false);
  });

  it("rejects an expectation that is not a map", () => {
    expect(gradeRange("0..1", { confidence: 0.5 }).details).toBe("range expects an object of path: { lt, lte, gt, gte } pairs");
  });
});

describe("BoundsSchema", () => {
  it("requires at least one bound", () => {
    expect(BoundsSchema.safeParse({}).success).toBe(false);
    expect(BoundsSchema.safeParse({ min: 1 }).success).toBe(true);
  });
});
