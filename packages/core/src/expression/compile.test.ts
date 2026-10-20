import { describe, expect, it } from "vitest";
import { freeVariables, referencedParams } from "./analysis.js";
import { compile } from "./compile.js";
import { dimEquals, parseUnit } from "./units.js";
import { parseOrThrow } from "./parser.js";
import { expandModelCalls, type ModelContext } from "./model-calls.js";
import { evaluate } from "./evaluator.js";

describe("compile", () => {
  it("returns a reusable closure", () => {
    const r = compile("x^2 + $a");
    if (!r.ok) throw r.error;
    expect(r.value.run({ vars: { x: 2 }, params: { a: 1 } })).toBe(5);
    expect(r.value.run({ vars: { x: 3 }, params: { a: 1 } })).toBe(10);
    expect(r.value.variables).toEqual(["x"]);
    expect(r.value.params).toEqual(["a"]);
    expect(r.value.safeRun({ params: { a: 1 } })).toMatchObject({ ok: false, error: { code: "unknown_identifier" } });
    expect(() => r.value.run({})).toThrow(/unknown identifier/);
  });

  it("exposes the result dimension", () => {
    const r = compile("3 'm/s' * 2 's'");
    if (!r.ok) throw r.error;
    expect(dimEquals(r.value.dimension, parseUnit("m").dim)).toBe(true);
  });

  it("returns typed errors instead of throwing", () => {
    expect(compile("1 +")).toMatchObject({ ok: false, error: { code: "syntax" } });
    expect(compile("foo(1)")).toMatchObject({ ok: false, error: { code: "unknown_identifier" } });
    expect(compile("sin(1, 2)")).toMatchObject({ ok: false, error: { code: "arity" } });
    expect(compile("1 'm' + 1 's'")).toMatchObject({ ok: false, error: { code: "unit_mismatch" } });
    expect(compile("[1, 2] + 1")).toMatchObject({ ok: false, error: { code: "syntax" } });
  });

  it("forwards limits to the evaluator", () => {
    const r = compile("-----1", { maxDepth: 3 });
    if (!r.ok) throw r.error;
    expect(r.value.safeRun()).toMatchObject({ ok: false, error: { code: "max_depth" } });
  });

  it("applies declared dimensions", () => {
    const r = compile("$v * 2 's'", { dimensions: { params: { v: parseUnit("m/s").dim } } });
    expect(r.ok && dimEquals(r.value.dimension, parseUnit("m").dim)).toBe(true);
    expect(compile("$v + 1 'm'", { dimensions: { params: { v: parseUnit("m/s").dim } } }).ok).toBe(false);
  });
});

describe("freeVariables / referencedParams", () => {
  it("excludes bound variables, constants and function names", () => {
    const ast = parseOrThrow("integral(x * y, x, 0, z) + pi + sin(t) + $n * $m + $n");
    expect(freeVariables(ast)).toEqual(["t", "y", "z"]);
    expect(referencedParams(ast)).toEqual(["m", "n"]);
  });

  it("keeps a variable free outside the binder body", () => {
    expect(freeVariables(parseOrThrow("integral(x, x, 0, 1) + x"))).toEqual(["x"]);
    expect(freeVariables(parseOrThrow("sum(k, k, 1, n)"))).toEqual(["n"]);
  });

  it("treats params and idents separately", () => {
    expect(freeVariables(parseOrThrow("$x + 1"))).toEqual([]);
    expect(referencedParams(parseOrThrow("x"))).toEqual([]);
  });
});

describe("expandModelCalls", () => {
  const model: ModelContext = {
    expr: parseOrThrow("x^2"), variable: "x", domain: [0, 2], aliases: new Set(["f", "model"]),
  };
  const val = (src: string, params: Record<string, number> = {}): number => {
    const r = evaluate(expandModelCalls(parseOrThrow(src), model), { params }, { maxEvalMs: 1000 });
    if (!r.ok) throw r.error;
    return r.value;
  };

  it("expands riemann shorthand over the model domain", () => {
    expect(val("riemann_left($n)", { n: 4 })).toBeCloseTo(1.75, 12);
    expect(val("riemann_right(2)")).toBeCloseTo(5, 12);
    expect(val("riemann_mid(2)")).toBeCloseTo(2.5, 12);
    expect(val("trapezoid(2)")).toBeCloseTo(3, 12);
  });

  it("expands integral, derivative and aliases", () => {
    expect(val("integral")).toBeCloseTo(8 / 3, 6);
    expect(val("integral()")).toBeCloseTo(8 / 3, 6);
    expect(val("derivative(3)")).toBeCloseTo(6, 5);
    expect(val("f(3) + model(2)")).toBe(13);
  });

  it("leaves full-arity calls and unexpandable shorthand untouched", () => {
    expect(val("integral(x, x, 0, 1)")).toBeCloseTo(0.5, 9);
    const withoutDomain: ModelContext = { expr: model.expr, variable: model.variable, aliases: model.aliases };
    const ast = expandModelCalls(parseOrThrow("riemann_left(4)"), withoutDomain);
    expect(ast).toEqual(parseOrThrow("riemann_left(4)"));
  });
});
