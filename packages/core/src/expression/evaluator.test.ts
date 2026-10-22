import { describe, expect, it, vi } from "vitest";
import { evaluate } from "./evaluator.js";
import { parseOrThrow } from "./parser.js";
import type { Scope } from "./evaluator.js";

const run = (src: string, scope: Scope = {}): number => {
  const r = evaluate(parseOrThrow(src), scope);
  if (!r.ok) throw r.error;
  return r.value;
};
const code = (src: string, scope: Scope = {}): string | undefined => {
  const r = evaluate(parseOrThrow(src), scope);
  return r.ok ? undefined : r.error.code;
};

describe("evaluate", () => {
  it.each([
    ["1 + 2 * 3", 7],
    ["2^3^2", 512],
    ["-2^2", -4],
    ["7 % 4", 3],
    ["+3", 3],
    ["10 / 4", 2.5],
    ["1 < 2", 1],
    ["2 <= 1", 0],
    ["2 == 2", 1],
    ["2 != 2", 0],
    ["3 >= 3", 1],
    ["3 > 4", 0],
    ["if(1 < 2, 10, 20)", 10],
    ["if(0, 10, 20)", 20],
    ["pi", Math.PI],
    ["sin(pi / 2)", 1],
  ])("%s = %d", (src, expected) => {
    expect(run(src)).toBeCloseTo(expected, 12);
  });

  it("binds variables and params", () => {
    expect(run("x^2 + $n", { vars: { x: 3 }, params: { n: 1 } })).toBe(10);
  });

  it("converts unit literals to SI", () => {
    expect(run("90 'deg'")).toBeCloseTo(Math.PI / 2, 12);
    expect(run("50 '%'")).toBeCloseTo(0.5, 12);
  });

  it("evaluates if lazily", () => {
    expect(run("if(1, 5, 1/0)")).toBe(5);
  });

  it("reads $name from scope when it is not a param, and hints at the fix", () => {
    expect(run("$d + 1", { vars: { d: 2 } })).toBe(3);
    const r = evaluate(parseOrThrow("$q"), { params: { a: 1 } });
    expect(!r.ok && r.error.message).toContain("known: $a");
    const bare = evaluate(parseOrThrow("a + 1"), { params: { a: 1 } });
    expect(!bare.ok && bare.error.message).toContain("write $a");
  });

  it("ignores inherited object keys as params", () => {
    expect(code("$constructor", {})).toBe("unknown_identifier");
  });
});

describe("evaluate: budgets", () => {
  it("enforces maxDepth on hand-built deep ASTs", () => {
    const deep = "-".repeat(20) + "1";
    expect(evaluate(parseOrThrow(deep), {}, { maxDepth: 5 })).toMatchObject({
      ok: false,
      error: { code: "max_depth" },
    });
    expect(evaluate(parseOrThrow(deep), {}, {}).ok).toBe(true);
  });

  it("enforces maxSteps deterministically with a timeout", () => {
    const sum = parseOrThrow("sum(i, i, 1, 1000)");
    expect(evaluate(sum, {}, { maxSteps: 100, maxEvalMs: Number.POSITIVE_INFINITY })).toMatchObject(
      {
        ok: false,
        error: { code: "timeout", message: "evaluation exceeded its step budget" },
      },
    );
    expect(evaluate(sum, {}, { maxEvalMs: Number.POSITIVE_INFINITY })).toEqual({
      ok: true,
      value: 500_500,
    });
  });

  it("enforces maxEvalMs with a timeout", () => {
    const heavy = parseOrThrow(
      "integral(integral(integral(x + y + z, x, 0, 1), y, 0, 1), z, 0, 1)",
    );
    const clock = vi.spyOn(Date, "now").mockReturnValue(2).mockReturnValueOnce(0);
    try {
      expect(evaluate(heavy, {}, { maxEvalMs: 1 })).toMatchObject({
        ok: false,
        error: { code: "timeout", message: "evaluation exceeded its time budget" },
      });
      clock.mockReturnValue(0);
      expect(evaluate(parseOrThrow("integral(x, x, 0, 1)"), {}, {})).toEqual({
        ok: true,
        value: 0.5,
      });
    } finally {
      clock.mockRestore();
    }
  });
});

describe("evaluate: conditionals and errors", () => {
  it("evaluates the ternary and logical operators lazily, as 0/1", () => {
    expect(run("$d < 2 ? 10 : $d < 5 ? 20 : 30", { params: { d: 3 } })).toBe(20);
    expect(run("0 ? 1/0 : 7")).toBe(7);
    expect(run("0 && 1/0")).toBe(0);
    expect(run("2 || 1/0")).toBe(1);
    expect(run("1 < 2 && 3 > 2 || 0")).toBe(1);
    expect(run("0 || 0")).toBe(0);
  });

  it.each([
    ["1 / 0", "division_by_zero"],
    ["1 % 0", "division_by_zero"],
    ["ln(0)", "domain"],
    ["sqrt(-1)", "domain"],
    ["(-8)^0.5", "domain"],
    ["exp(1000)", "domain"],
    ["q", "unknown_identifier"],
    ["$zz", "unknown_identifier"],
    ["nope(1)", "unknown_identifier"],
    ["sin(1, 2)", "arity"],
    ["[1, 2]", "syntax"],
  ])("%s fails with %s", (src, expected) => {
    expect(code(src)).toBe(expected);
  });
});
