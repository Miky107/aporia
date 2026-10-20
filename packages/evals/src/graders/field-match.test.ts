import { describe, expect, it } from "vitest";
import { gradeFieldMatch } from "./field-match";

describe("gradeFieldMatch", () => {
  it("passes when every expected path holds the expected value", () => {
    const actual = { intent: "prediction", prediction: { kind: "direction", value: "up" } };
    const result = gradeFieldMatch({ intent: "prediction", "prediction.kind": "direction" }, actual);
    expect(result).toEqual({ pass: true, score: 1, details: "2 of 2 checks passed" });
  });

  it("compares strings after trimming, case folding and NFC normalization", () => {
    const result = gradeFieldMatch({ name: "  Café  " }, { name: "café" });
    expect(result.pass).toBe(true);
  });

  it("fails with a score equal to the passing fraction", () => {
    const result = gradeFieldMatch({ a: 1, b: 2 }, { a: 1, b: 3 });
    expect(result.pass).toBe(false);
    expect(result.score).toBe(0.5);
    expect(result.details).toContain("b expected 2, got 3");
  });

  it("fails when the path is missing from the output", () => {
    const result = gradeFieldMatch({ "prediction.kind": "direction" }, { prediction: {} });
    expect(result.pass).toBe(false);
    expect(result.details).toContain("got nothing");
  });

  it("does not treat a number as a string", () => {
    expect(gradeFieldMatch({ n: "1" }, { n: 1 }).pass).toBe(false);
  });

  it("rejects an expectation that is not a map", () => {
    expect(gradeFieldMatch(["up"], { a: 1 })).toEqual({
      pass: false,
      score: 0,
      details: "field-match expects an object of path: value pairs",
    });
  });

  it("passes trivially with no assertions", () => {
    expect(gradeFieldMatch({}, {})).toEqual({ pass: true, score: 1, details: "no assertions" });
  });
});
