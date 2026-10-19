import { describe, expect, it } from "vitest";
import { gradeContains } from "./contains";

describe("gradeContains", () => {
  it("passes when the text contains every needle, ignoring case", () => {
    const actual = { explanation: "La suma de Riemann se acerca al área" };
    expect(gradeContains({ explanation: ["suma de riemann", "ÁREA"] }, actual).pass).toBe(true);
    expect(gradeContains({ explanation: ["SUMA de riemann", "error"] }, actual).pass).toBe(false);
  });

  it("scores by the fraction of needles found", () => {
    const result = gradeContains({ text: ["alpha", "beta", "gamma", "delta"] }, { text: "alpha beta" });
    expect(result.pass).toBe(false);
    expect(result.score).toBe(0.5);
  });

  it("fails when the value is not a string", () => {
    expect(gradeContains({ text: ["1"] }, { text: 1 }).pass).toBe(false);
  });

  it("fails when the path is missing", () => {
    expect(gradeContains({ text: ["x"] }, {}).pass).toBe(false);
  });

  it("fails an empty or non-string needle list", () => {
    expect(gradeContains({ text: [] }, { text: "x" }).details).toContain("non-empty list of strings");
    expect(gradeContains({ text: [1] }, { text: "1" }).pass).toBe(false);
  });

  it("rejects an expectation that is not a map", () => {
    expect(gradeContains(["x"], { text: "x" }).pass).toBe(false);
  });
});
