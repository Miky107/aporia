import { describe, expect, it } from "vitest";
import { gradeContains } from "./contains";

describe("gradeContains", () => {
  it("passes when the text contains every needle, ignoring case", () => {
    const actual = { explanation: "The Riemann sum approaches the area" };
    expect(gradeContains({ explanation: ["riemann SUM", "AREA"] }, actual).pass).toBe(true);
    expect(gradeContains({ explanation: ["RIEMANN sum", "error"] }, actual).pass).toBe(false);
  });

  it("scores by the fraction of needles found", () => {
    const result = gradeContains({ text: ["alpha", "beta", "gamma", "delta"] }, { text: "alpha beta" });
    expect(result.pass).toBe(false);
    expect(result.score).toBe(0.5);
  });

  it("fails when the value is not a string", () => {
    expect(gradeContains({ text: ["1"] }, { text: 1 }).pass).toBe(false);
  });

  it("matches a needle in any string element of an array, ignoring case", () => {
    const actual = { concepts: ["Storming of the Bastille", "estates-general"] };
    expect(gradeContains({ concepts: ["Bastille"] }, actual).pass).toBe(true);
    expect(gradeContains({ concepts: ["bastille", "ESTATES"] }, actual).pass).toBe(true);
  });

  it("fails an array when no element contains the needle, and says what was found", () => {
    const result = gradeContains({ concepts: ["Bastille"] }, { concepts: ["Tennis Court Oath"] });
    expect(result.pass).toBe(false);
    expect(result.details).toContain('concepts does not contain "Bastille"');
    expect(result.details).toContain('(found ["Tennis Court Oath"])');
  });

  it("ignores non-string elements of an array", () => {
    expect(gradeContains({ concepts: ["1789"] }, { concepts: [1789, null, { text: "1789" }] }).pass).toBe(false);
    expect(gradeContains({ concepts: ["1789"] }, { concepts: [1789, "in 1789"] }).pass).toBe(true);
  });

  it("truncates a long found value in the failure label", () => {
    const long = "x".repeat(500);
    const result = gradeContains({ text: ["needle"] }, { text: long });
    expect(result.details.length).toBeLessThan(300);
    expect(result.details).toContain("...");
  });

  it("reports nothing found when the path is missing", () => {
    expect(gradeContains({ text: ["x"] }, {}).details).toContain("(found nothing)");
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
