import { describe, expect, it } from "vitest";
import { ExprError } from "./errors.js";
import { MAX_SOURCE_LENGTH } from "./limits.js";
import { tokenize } from "./tokenizer.js";

const kinds = (s: string): string[] => tokenize(s).map((t) => `${t.kind}:${t.text}`);

describe("tokenize", () => {
  it("splits numbers, units, idents, params and operators", () => {
    expect(kinds("3 'm/s' + $n*x1")).toEqual([
      "num:3", "unit:m/s", "op:+", "param:n", "op:*", "ident:x1", "end:",
    ]);
  });

  it("reads decimals and exponents", () => {
    expect(kinds("1.5e-3 2E+2")).toEqual(["num:1.5e-3", "num:2E+2", "end:"]);
  });

  it("prefers two-character operators", () => {
    expect(kinds("a<=b!=c")).toEqual(["ident:a", "op:<=", "ident:b", "op:!=", "ident:c", "end:"]);
  });

  it("accepts the middle dot inside units", () => {
    expect(kinds("1 'kg·m/s^2'")[1]).toBe("unit:kg·m/s^2");
  });

  it("rejects unknown characters with a position", () => {
    expect(() => tokenize("1 # 2")).toThrow(ExprError);
    try { tokenize("1 # 2"); } catch (e) { expect((e as ExprError).position).toBe(2); }
  });

  it("rejects over-long input", () => {
    expect(() => tokenize("1".repeat(MAX_SOURCE_LENGTH + 1))).toThrow(/longer/);
  });
});
