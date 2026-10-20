import { describe, expect, it } from "vitest";
import { FUNCTIONS } from "./functions/index.js";
import { evaluate } from "./evaluator.js";
import { parseOrThrow } from "./parser.js";
import { binomialPmf, normalPdf } from "./functions/probability.js";

const val = (src: string): number => {
  const r = evaluate(parseOrThrow(src), { vars: { z: 2 } }, { maxEvalMs: 1000 });
  if (!r.ok) throw r.error;
  return r.value;
};
const code = (src: string): string | undefined => {
  const r = evaluate(parseOrThrow(src), {}, { maxEvalMs: 1000 });
  return r.ok ? undefined : r.error.code;
};

describe("allowlist", () => {
  it("contains exactly the functions of expression.yaml with their arities", () => {
    const expected: Record<string, number> = {
      sin: 1, cos: 1, tan: 1, asin: 1, acos: 1, atan: 1, atan2: 2, exp: 1, ln: 1, log10: 1, sqrt: 1, abs: 1,
      floor: 1, ceil: 1, round: 1, sign: 1, min: 2, max: 2, clamp: 3, lerp: 3, pow: 2, sum: 4, integral: 4,
      derivative: 3, riemann_left: 4, riemann_right: 4, riemann_mid: 4, trapezoid: 4, dot: 2, norm: 1, angle: 2,
      normal_pdf: 3, binomial_pmf: 3,
    };
    expect(Object.fromEntries(Object.entries(FUNCTIONS).map(([k, v]) => [k, v.arity]))).toEqual(expected);
  });
});

describe("elementary", () => {
  it.each([
    ["sin(0)", 0], ["cos(0)", 1], ["tan(0)", 0], ["asin(1)", Math.PI / 2], ["acos(1)", 0], ["atan(1)", Math.PI / 4],
    ["atan2(1, 1)", Math.PI / 4], ["exp(1)", Math.E], ["ln(e)", 1], ["log10(1000)", 3], ["sqrt(9)", 3],
    ["abs(-4)", 4], ["floor(1.7)", 1], ["ceil(1.2)", 2], ["round(1.5)", 2], ["sign(-9)", -1],
    ["min(2, 3)", 2], ["max(2, 3)", 3], ["clamp(5, 0, 1)", 1], ["clamp(-5, 0, 1)", 0], ["clamp(0.5, 0, 1)", 0.5],
    ["lerp(10, 20, 0.25)", 12.5], ["pow(2, 10)", 1024], ["dot(3, 4)", 12], ["norm(-3)", 3], ["angle(0, 1)", Math.PI / 2],
  ])("%s = %d", (src, expected) => {
    expect(val(src)).toBeCloseTo(expected, 12);
  });

  it.each([["ln(0)"], ["ln(-1)"], ["log10(0)"], ["sqrt(-1)"], ["asin(2)"], ["acos(-2)"], ["pow(0, -1)"]])(
    "%s is a domain error",
    (src) => { expect(code(src)).toBe("domain"); },
  );
});

describe("numeric calculus", () => {
  it("integral of x^2 on [0,1] is 1/3 within 1e-6", () => {
    expect(Math.abs(val("integral(x^2, x, 0, 1)") - 1 / 3)).toBeLessThan(1e-6);
  });

  it("integral handles reversed bounds, empty ranges and outer variables", () => {
    expect(val("integral(x, x, 1, 0)")).toBeCloseTo(-0.5, 9);
    expect(val("integral(x, x, 2, 2)")).toBe(0);
    expect(val("integral(x * z, x, 0, 1)")).toBeCloseTo(1, 9);
  });

  it("integrates sin over a period to ~0 and exp to e - 1", () => {
    expect(Math.abs(val("integral(sin(x), x, 0, 2 * pi)"))).toBeLessThan(1e-9);
    expect(val("integral(exp(x), x, 0, 1)")).toBeCloseTo(Math.E - 1, 8);
  });

  it("derivative is central difference with h = 1e-6", () => {
    expect(val("derivative(x^2, x, 3)")).toBeCloseTo(6, 5);
    expect(val("derivative(sin(x), x, 0)")).toBeCloseTo(1, 6);
  });

  it("riemann sums bracket the integral for an increasing function", () => {
    const left = val("riemann_left(x^2, x, [0, 1], 4)");
    const right = val("riemann_right(x^2, x, [0, 1], 4)");
    const mid = val("riemann_mid(x^2, x, [0, 1], 4)");
    expect(left).toBeCloseTo(0.21875, 12);
    expect(right).toBeCloseTo(0.46875, 12);
    expect(mid).toBeCloseTo(0.328125, 12);
    expect(left).toBeLessThan(1 / 3);
    expect(right).toBeGreaterThan(1 / 3);
  });

  it("trapezoid converges as n grows", () => {
    expect(val("trapezoid(x^2, x, [0, 1], 4)")).toBeCloseTo(0.34375, 12);
    expect(Math.abs(val("trapezoid(x^2, x, [0, 1], 1000)") - 1 / 3)).toBeLessThan(1e-6);
  });

  it("riemann sums converge to the integral", () => {
    expect(Math.abs(val("riemann_left(x^2, x, [0, 1], 10000)") - 1 / 3)).toBeLessThan(1e-4);
  });

  it("sum is inclusive over an integer range", () => {
    expect(val("sum(k, k, 1, 100)")).toBe(5050);
    expect(val("sum(k, k, 3, 2)")).toBe(0);
  });

  it("rejects bad counts and ranges as domain errors", () => {
    expect(code("riemann_left(x, x, [0, 1], 0)")).toBe("domain");
    expect(code("riemann_left(x, x, [0, 1], 2.5)")).toBe("domain");
    expect(code("trapezoid(x, x, [0, 1], 0)")).toBe("domain");
    expect(code("sum(k, k, 1.5, 3)")).toBe("domain");
    expect(code("sum(k, k, 0, 1000000)")).toBe("domain");
  });

  it("validates binder call shape", () => {
    expect(code("integral(x, 1, 0, 1)")).toBe("arity");
    expect(code("riemann_left(x, x, 0, 4)")).toBe("arity");
    expect(code("integral(x, x, 0)")).toBe("arity");
  });

  it("scopes the bound variable to the body only", () => {
    expect(code("integral(x, x, 0, x)")).toBe("unknown_identifier");
  });
});

describe("probability", () => {
  it("binomial pmf matches known values", () => {
    expect(binomialPmf(2, 4, 0.5)).toBeCloseTo(0.375, 12);
    expect(binomialPmf(0, 5, 0.1)).toBeCloseTo(0.9 ** 5, 12);
    expect(binomialPmf(5, 4, 0.5)).toBe(0);
    expect(binomialPmf(0, 3, 0)).toBe(1);
    expect(binomialPmf(1, 3, 0)).toBe(0);
    expect(binomialPmf(3, 3, 1)).toBe(1);
    expect(binomialPmf(2, 3, 1)).toBe(0);
  });

  it("binomial pmf sums to 1", () => {
    const total = Array.from({ length: 21 }, (_, k) => binomialPmf(k, 20, 0.3)).reduce((a, b) => a + b, 0);
    expect(total).toBeCloseTo(1, 12);
  });

  it("normal pdf peaks at 1/sqrt(2 pi)", () => {
    expect(normalPdf(0, 0, 1)).toBeCloseTo(1 / Math.sqrt(2 * Math.PI), 12);
    expect(normalPdf(1, 1, 2)).toBeCloseTo(1 / (2 * Math.sqrt(2 * Math.PI)), 12);
  });

  it("rejects invalid parameters", () => {
    expect(code("binomial_pmf(1.5, 3, 0.5)")).toBe("domain");
    expect(code("binomial_pmf(1, -3, 0.5)")).toBe("domain");
    expect(code("binomial_pmf(1, 3, 1.5)")).toBe("domain");
    expect(code("normal_pdf(0, 0, 0)")).toBe("domain");
    expect(val("binomial_pmf(2, 4, 0.5)")).toBeCloseTo(0.375, 12);
  });
});
