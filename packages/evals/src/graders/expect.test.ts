import { describe, expect, it } from "vitest";
import { gradeAbsent } from "./absent";
import { gradeExpect } from "./expect";

const OUT = { confidence: 0.6, intent: "prediction", tags: ["a", "b"], text: "I think it GOES UP", nested: { v: null } };

function passes(spec: unknown, actual: unknown = OUT): boolean {
  return gradeExpect({ x: spec }, { x: actual }).pass;
}

describe("gradeExpect operators", () => {
  it("compares numbers with lt, lte, gt, gte", () => {
    const check = (spec: unknown) => gradeExpect({ confidence: spec }, OUT).pass;
    expect(check({ lt: 0.75, gte: 0.45 })).toBe(true);
    expect(check({ lt: 0.6 })).toBe(false);
    expect(check({ lte: 0.6 })).toBe(true);
    expect(check({ gt: 0.6 })).toBe(false);
    expect(check({ gt: 0.5 })).toBe(true);
    expect(check({ gte: "x" })).toBe(false);
  });

  it("supports eq, in and notIn", () => {
    expect(passes({ eq: "up" }, "UP")).toBe(true);
    expect(passes({ eq: "up" }, "down")).toBe(false);
    expect(passes({ in: ["up", "down"] }, "down")).toBe(true);
    expect(passes({ in: ["up"] }, "flat")).toBe(false);
    expect(passes({ notIn: ["up"] }, "flat")).toBe(true);
    expect(passes({ notIn: ["up"] }, "up")).toBe(false);
  });

  it("supports contains and notContains on strings and arrays", () => {
    expect(gradeExpect({ text: { contains: "goes up" } }, OUT).pass).toBe(true);
    expect(gradeExpect({ tags: { contains: ["a", "b"] } }, OUT).pass).toBe(true);
    expect(gradeExpect({ tags: { contains: "z" } }, OUT).pass).toBe(false);
    expect(gradeExpect({ text: { notContains: "goes down" } }, OUT).pass).toBe(true);
    expect(gradeExpect({ text: { notContains: "goes up" } }, OUT).pass).toBe(false);
    expect(gradeExpect({ missing: { notContains: "x" } }, OUT).pass).toBe(true);
    expect(gradeExpect({ text: { contains: 3 } }, OUT).pass).toBe(false);
  });

  it("supports matches, including the (?i) prefix", () => {
    expect(gradeExpect({ text: { matches: "^I think" } }, OUT).pass).toBe(true);
    expect(gradeExpect({ text: { matches: "^i think" } }, OUT).pass).toBe(false);
    expect(gradeExpect({ text: { matches: "(?i)^i think" } }, OUT).pass).toBe(true);
    expect(gradeExpect({ text: { matches: "(" } }, OUT).pass).toBe(false);
  });

  it("supports absent for missing and present paths", () => {
    expect(gradeExpect({ missing: { absent: true } }, OUT).pass).toBe(true);
    expect(gradeExpect({ intent: { absent: true } }, OUT).pass).toBe(false);
    expect(gradeExpect({ intent: { absent: false } }, OUT).pass).toBe(true);
    expect(gradeAbsent({ missing: { absent: true } }, OUT).pass).toBe(true);
    expect(gradeAbsent({ intent: { absent: true } }, OUT).pass).toBe(false);
  });

  it("treats a plain scalar as normalized equality, and a missing path as null", () => {
    expect(gradeExpect({ intent: "PREDICTION" }, OUT).pass).toBe(true);
    expect(gradeExpect({ missing: null }, OUT).pass).toBe(true);
    expect(gradeExpect({ missing: "x" }, OUT).pass).toBe(false);
  });

  it("combines operators on one path (all must hold)", () => {
    expect(gradeExpect({ confidence: { gte: 0.5, lt: 0.55 } }, OUT).pass).toBe(false);
  });
});

describe("gradeExpect deprecated aliases and errors", () => {
  it("accepts min and max as gte and lte", () => {
    expect(gradeExpect({ confidence: { min: 0.6, max: 0.6 } }, OUT).pass).toBe(true);
    expect(gradeExpect({ confidence: { max: 0.5 } }, OUT).pass).toBe(false);
    expect(gradeExpect({ confidence: { min: 0.7 } }, OUT).pass).toBe(false);
  });

  it("fails with an invalid-expectation message on an unknown operator", () => {
    const result = gradeExpect({ confidence: { between: [0, 1] } }, OUT);
    expect(result.pass).toBe(false);
    expect(result.details).toContain("between");
  });

  it("rejects an expectation that is not a map", () => {
    expect(gradeExpect("x", OUT).pass).toBe(false);
  });
});
