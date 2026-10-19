import { describe, expect, it } from "vitest";
import { equalExact, equalNormalized, gradeEquality } from "./equality";
import { asRecord, foldChecks, invalidExpectation } from "./checks";

describe("equalNormalized", () => {
  it("folds case, trims and normalizes Unicode for strings", () => {
    expect(equalNormalized(" Café ", "café")).toBe(true);
  });

  it("compares non-strings deeply and strictly", () => {
    expect(equalNormalized([1, { a: 2 }], [1, { a: 2 }])).toBe(true);
    expect(equalNormalized(1, "1")).toBe(false);
  });
});

describe("equalExact", () => {
  it("does not normalize strings", () => {
    expect(equalExact("Up", "up")).toBe(false);
  });
});

describe("gradeEquality", () => {
  it("grades each path with the given matcher", () => {
    const result = gradeEquality("demo", { a: "X" }, { a: "x" }, equalNormalized);
    expect(result.pass).toBe(true);
  });

  it("rejects non-map expectations under the grader name", () => {
    expect(gradeEquality("demo", null, {}, equalExact).details).toBe("demo expects an object of path: value pairs");
  });
});

describe("foldChecks", () => {
  it("passes when every check passes", () => {
    expect(foldChecks([{ ok: true, label: "a" }, { ok: true, label: "b" }])).toEqual({
      pass: true,
      score: 1,
      details: "2 of 2 checks passed",
    });
  });

  it("scores by passing fraction and lists failing labels", () => {
    const result = foldChecks([{ ok: true, label: "a" }, { ok: false, label: "b" }, { ok: false, label: "c" }]);
    expect(result.pass).toBe(false);
    expect(result.score).toBeCloseTo(1 / 3);
    expect(result.details).toBe("failed: b; c");
  });
});

describe("asRecord and invalidExpectation", () => {
  it("accepts only plain objects", () => {
    expect(asRecord({ a: 1 })).toEqual({ a: 1 });
    expect(asRecord([1])).toBeUndefined();
    expect(asRecord(null)).toBeUndefined();
    expect(asRecord("x")).toBeUndefined();
  });

  it("builds a failing result naming the expected shape", () => {
    expect(invalidExpectation("range", "a map")).toEqual({ pass: false, score: 0, details: "range expects a map" });
  });
});
