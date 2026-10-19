import { describe, expect, it } from "vitest";
import { collectHoleNames, DEFAULT_HOLES, fillHoles, missingHoles } from "./holes";

describe("collectHoleNames", () => {
  it("finds holes in strings, arrays and nested objects", () => {
    expect(collectHoleNames({ a: "{{x}}", b: ["{{y}} and {{x}}"], c: { d: "none" } })).toEqual(["x", "y", "x"]);
  });

  it("ignores non-string scalars", () => {
    expect(collectHoleNames([1, true, null])).toEqual([]);
  });
});

describe("fillHoles", () => {
  it("replaces a whole-string hole with the typed value", () => {
    expect(fillHoles({ domain: "{{domain}}" }, { domain: [0, 2] })).toEqual({ domain: [0, 2] });
  });

  it("substitutes embedded holes as text, using JSON for non-strings", () => {
    expect(fillHoles("f = {{expr}} on {{domain}}", { expr: "x^2", domain: [0, 2] })).toBe("f = x^2 on [0,2]");
  });

  it("leaves unknown holes in place", () => {
    expect(fillHoles("{{nope}}", {})).toBe("{{nope}}");
  });

  it("keeps non-string leaves unchanged", () => {
    expect(fillHoles({ n: 1, ok: true }, {})).toEqual({ n: 1, ok: true });
  });
});

describe("missingHoles", () => {
  it("lists each undefined hole once", () => {
    expect(missingHoles("{{a}} {{b}} {{a}}", { b: 1 })).toEqual(["a"]);
  });

  it("is empty when every hole has a value", () => {
    expect(missingHoles({ x: "{{expr}}" }, DEFAULT_HOLES)).toEqual([]);
  });
});
