import { expect, it } from "vitest";
import { typesetMath, clearMathCache, mathCacheUsage } from "./index.js";

it("typesets whole fractions and identifies distinct terms in one expression", () => {
  clearMathCache();
  const value = typesetMath("\\frac{ {{numerator}} }{ {{denominator}} }", {
    numerator: "a+b",
    denominator: "c^2",
  });
  expect(value.width).toBeGreaterThan(0);
  expect(value.height).toBeGreaterThan(0);
  expect(value.tree.tag).toBe("svg");
  expect(value.parts).toEqual(["numerator", "denominator"]);
  expect(JSON.stringify(value.tree)).toContain("data-math-part");
  expect(
    typesetMath("\\frac{ {{numerator}} }{ {{denominator}} }", {
      numerator: "a+b",
      denominator: "c^2",
    }),
  ).toBe(value);
  expect(mathCacheUsage().entries).toBe(1);
  expect(mathCacheUsage().bytes).toBeLessThanOrEqual(mathCacheUsage().limit);
});
it("loads packaged mathematical alphabets and operators without an async font loader", () => {
  for (const tex of [
    "\\mathcal{ABC}",
    "\\mathbb{R}",
    "\\sum_{i=0}^{n} x_i",
    "\\int_{0}^{1} x^2 \\,dx",
    "\\left(\\frac{x}{y}\\right)^2",
    "\\begin{bmatrix}1&2\\\\3&4\\end{bmatrix}",
  ]) {
    expect(typesetMath(tex).svg).toContain("<svg");
  }
});
it("refuses ambiguous parts, unknown notation and resource macros", () => {
  expect(() => typesetMath("{{x}}+{{x}}", { x: "a" })).toThrow("ambiguous");
  expect(() => typesetMath("{{x}}", {})).toThrow("unknown");
  expect(() => typesetMath("x", { a: "b" })).toThrow("unused");
  expect(() => typesetMath("\\href{https://example.com}{x}")).toThrow("macro");
  expect(() => typesetMath("{{x}}", { x: "\\require{a}" })).toThrow("macro");
  expect(() => typesetMath("\\frac{")).toThrow();
});
