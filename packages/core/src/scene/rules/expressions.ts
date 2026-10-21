import { parse, referencedParams } from "../../expression/index.js";
import { derivedSources } from "../model-fields.js";
import { declaredParams } from "./params.js";
import { indexed, violation, type Rule, type Violation } from "../violation.js";

/** Props whose string value is an expression (besides the literal `model`), plus any `$param` string. */
const EXPRESSION_PROPS: ReadonlySet<string> = new Set(["of", "value"]);

/** `<primitiveId>.<prop>` (e.g. `r.value` in a riemann-area scene) reads another primitive, not an expression. */
const PRIMITIVE_REFERENCE = /^[a-z][a-z0-9_-]*\.[A-Za-z_][\w.]*$/;

const isExpressionProp = (name: string, value: unknown): value is string =>
  typeof value === "string" &&
  value !== "model" &&
  !PRIMITIVE_REFERENCE.test(value) &&
  (EXPRESSION_PROPS.has(name) || value.startsWith("$"));

export const modelExprParses: Rule = {
  id: "model-expr-parses",
  check(spec) {
    const expr = spec.model.expr;
    if (expr === undefined) return [];
    const parsed = parse(expr);
    return parsed.ok ? [] : [violation("model-expr-parses", "model.expr", parsed.error.message)];
  },
};

export const propExprParses: Rule = {
  id: "prop-expr-parses",
  check: (spec) =>
    indexed(spec).flatMap(({ p, path }) =>
      Object.entries(p).flatMap(([name, value]): Violation[] => {
        if (!isExpressionProp(name, value)) return [];
        const parsed = parse(value);
        return parsed.ok
          ? []
          : [violation("prop-expr-parses", `${path}.${name}`, parsed.error.message)];
      }),
    ),
};

const paramsIn = (source: string): string[] => {
  const parsed = parse(source);
  return parsed.ok ? referencedParams(parsed.value) : [];
};

export const paramsDeclared: Rule = {
  id: "params-declared",
  check(spec) {
    const declared = declaredParams(spec);
    const sources: { path: string; source: string }[] = [
      ...(spec.model.expr === undefined ? [] : [{ path: "model.expr", source: spec.model.expr }]),
      ...Object.entries(derivedSources(spec.model.derived)).map(([name, source]) => ({
        path: `model.derived.${name}`,
        source,
      })),
      ...indexed(spec).flatMap(({ p, path }) =>
        Object.entries(p).flatMap(([name, value]) =>
          isExpressionProp(name, value) ? [{ path: `${path}.${name}`, source: value }] : [],
        ),
      ),
    ];
    return sources.flatMap(({ path, source }) =>
      paramsIn(source)
        .filter((name) => !declared.has(name))
        .map((name) => violation("params-declared", path, `$${name} is not a declared param`)),
    );
  },
};
