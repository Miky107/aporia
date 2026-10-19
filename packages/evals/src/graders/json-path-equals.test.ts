import { describe, expect, it } from "vitest";
import { gradeJsonPathEquals } from "./json-path-equals";

describe("gradeJsonPathEquals", () => {
  it("passes on strict deep equality of objects and arrays", () => {
    const actual = { domain: [0, 2], meta: { kind: "x" } };
    expect(gradeJsonPathEquals({ domain: [0, 2], meta: { kind: "x" } }, actual).pass).toBe(true);
  });

  it("does not forgive case or whitespace in strings", () => {
    expect(gradeJsonPathEquals({ intent: "Prediction" }, { intent: "prediction" }).pass).toBe(false);
  });

  it("does not coerce numeric strings", () => {
    expect(gradeJsonPathEquals({ n: 2 }, { n: "2" }).pass).toBe(false);
  });

  it("reports the failing path", () => {
    const result = gradeJsonPathEquals({ "a.b": [1] }, { a: { b: [2] } });
    expect(result.pass).toBe(false);
    expect(result.details).toContain("a.b expected [1], got [2]");
  });
});
