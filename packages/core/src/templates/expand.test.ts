import { describe, expect, it } from "vitest";
import { expandTemplate, type TemplateRequest } from "./expand.js";

const curve = (expr: string, a: number, b: number): TemplateRequest => ({
  id: "function-curve",
  params: { expr, a, b },
});
const riemann = (n: number, method = "left"): TemplateRequest => ({
  id: "riemann-area",
  params: { expr: "x^2", a: 0, b: 2, n, method },
});

function expanded(request: TemplateRequest) {
  const result = expandTemplate(request);
  if (!result.ok) throw new Error(result.errors.join("; "));
  return result;
}

function errorsOf(request: TemplateRequest): string {
  const result = expandTemplate(request);
  if (result.ok) throw new Error("expected the template to be rejected");
  return result.errors.join("\n");
}

describe("expandTemplate: function-curve", () => {
  it("fills the model, the axes and the curve from the expression and the domain", () => {
    const { spec, checks, title } = expanded(curve("x^2", 0, 2));
    expect(title).toBe("Graph of a function over an interval");
    expect(spec.model).toMatchObject({ kind: "function", expr: "x^2", domain: [0, 2] });
    expect(spec.primitives.map((primitive) => primitive.type)).toEqual(["axes", "curve"]);
    expect(spec.model.checks[0]).toMatchObject({ at: { x: 1 }, expect: { y: 1 } });
    expect(checks.every((check) => check.ok)).toBe(true);
  });

  it("sizes the y axis to include zero and the whole sampled range", () => {
    const { spec } = expanded(curve("x^2", 0, 2));
    const axes = spec.primitives[0] as unknown as { y: { range: [number, number] } };
    expect(axes.y.range[0]).toBeLessThan(0);
    expect(axes.y.range[1]).toBeGreaterThan(4);
  });

  it("accepts a negative lower bound and a fractional domain", () => {
    const { spec, checks } = expanded(curve("sin(x)", -1.5, 2.25));
    expect(spec.model.domain).toEqual([-1.5, 2.25]);
    expect(checks.every((check) => check.ok)).toBe(true);
  });

  it("rejects an expression that cannot be parsed", () => {
    expect(errorsOf(curve("x^^2", 0, 1))).toContain('hole "expr"');
  });

  it("rejects an expression that uses a name other than x", () => {
    expect(errorsOf(curve("x + y", 0, 1))).toContain("may use only x, not y");
  });

  it("rejects an expression that fails somewhere inside the domain and names the point", () => {
    expect(errorsOf(curve("1/x", -1, 1))).toContain("fails at x = 0: division by zero");
  });

  it("rejects an expression over the length limit", () => {
    const long = `x${"+1".repeat(90)}`;
    expect(errorsOf(curve(long, 0, 1))).toContain("1 to 160 characters");
  });

  it("rejects a domain whose lower bound is not below the upper bound", () => {
    expect(errorsOf(curve("x", 2, 2))).toContain('hole "b" must be greater than hole "a"');
  });

  it("rejects missing and unknown holes", () => {
    const missing = errorsOf({ id: "function-curve", params: { expr: "x", a: 0 } });
    expect(missing).toContain('missing hole "b"');
    const unknown = errorsOf({ id: "function-curve", params: { expr: "x", a: 0, b: 1, zz: 3 } });
    expect(unknown).toContain('unknown hole "zz"');
  });
});

describe("expandTemplate: riemann-area", () => {
  it("fills the slice count and the method into the area primitive", () => {
    const { spec } = expanded(riemann(4, "mid"));
    expect(spec.primitives[2]).toMatchObject({
      type: "area",
      id: "r",
      n: 4,
      method: "mid",
      interval: [0, 2],
    });
  });

  it.each(["left", "right", "mid"])(
    "passes the telescoping check for the %s rule at several slice counts",
    (method) => {
      for (const n of [1, 7, 512]) {
        const { checks } = expanded({
          id: "riemann-area",
          params: { expr: "sin(x) + x^3", a: -2, b: 3, n, method },
        });
        expect(checks.every((check) => check.ok)).toBe(true);
      }
    },
  );

  it("expands 512 slices within one second", () => {
    const start = performance.now();
    expanded(riemann(512));
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("rejects a slice count outside the range or not an integer", () => {
    expect(errorsOf(riemann(0))).toContain("must lie within [1, 512]");
    expect(errorsOf(riemann(513))).toContain("must lie within [1, 512]");
    expect(errorsOf(riemann(2.5))).toContain('hole "n" must be an integer');
  });

  it("rejects a method outside the enumeration", () => {
    expect(errorsOf(riemann(4, "simpson"))).toContain("must be one of left, right, mid");
  });
});
