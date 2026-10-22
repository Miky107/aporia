import type { SceneSpec } from "../../contracts.js";
import { parse, parseTextExpr, referencedParams, textConditions } from "../../expression/index.js";
import { derivedSources } from "../model-fields.js";
import { declaredParams } from "./params.js";
import { nestedSources, PRIMITIVE_REFERENCE } from "./nested.js";
import { indexed, violation, type Rule, type Violation } from "../violation.js";

/** Props whose string value is an expression (besides the literal `model`), plus any `$param` string. */
const EXPRESSION_PROPS: ReadonlySet<string> = new Set(["of", "value"]);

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

/** O(length) A source to check: the conditions of a text expression (`$n > 2 ? 'many' : 'few'`), else itself. */
const conditionsOf = (source: string): string[] =>
  source.includes("'") ? textConditions(parseTextExpr(source)) : [source];

/** O(props + nested values) Top-level expression props, then the expressions nested inside parts, objects and items. */
const propSources = (spec: SceneSpec): { path: string; source: string }[] => [
  ...indexed(spec).flatMap(({ p, path }) =>
    Object.entries(p).flatMap(([name, value]) =>
      isExpressionProp(name, value)
        ? conditionsOf(value).map((source) => ({ path: `${path}.${name}`, source }))
        : [],
    ),
  ),
  ...nestedSources(spec),
];

export const propExprParses: Rule = {
  id: "prop-expr-parses",
  check: (spec) =>
    propSources(spec).flatMap(({ path, source }): Violation[] => {
      const parsed = parse(source);
      return parsed.ok ? [] : [violation("prop-expr-parses", path, parsed.error.message)];
    }),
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
      ...propSources(spec),
    ];
    return sources.flatMap(({ path, source }) =>
      paramsIn(source)
        .filter((name) => !declared.has(name))
        .map((name) => violation("params-declared", path, `$${name} is not a declared param`)),
    );
  },
};
