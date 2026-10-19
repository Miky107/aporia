import {
  compileAst,
  expandModelCalls,
  modelContextFrom,
  parseOrThrow,
  type CompiledExpression,
  type SceneSpec,
} from "@aporia/core";
import type { Fn, Params } from "./types.js";

type ModelSpec = SceneSpec["model"];

const MAX_CACHE = 256;
const compiledCache = new Map<string, CompiledExpression>();

/** Parses and compiles a source once; throws a typed ExprError on syntax, arity or unit problems. */
export function compileCached(key: string, build: () => CompiledExpression): CompiledExpression {
  const hit = compiledCache.get(key);
  if (hit) return hit;
  if (compiledCache.size >= MAX_CACHE) compiledCache.clear();
  const made = build();
  compiledCache.set(key, made);
  return made;
}

/** Evaluates `source` with `$params` and the variables in scope, expanding model shorthands (`f(a)`, `riemann_left(n)`). */
export type ExpressionEvaluator = (source: string, vars?: Readonly<Record<string, number>>) => number;

export function createEvaluator(model: ModelSpec, aliases: ReadonlySet<string>, params: Params): ExpressionEvaluator {
  const context = modelContextFrom({ expr: model.expr, domain: model.domain, aliases });
  const key = `${model.expr ?? ""}|${String(model.domain)}|${[...aliases].join(",")}`;
  return (source, vars = {}) => {
    const compiled = compileCached(`${key}#${source}`, () => {
      const ast = parseOrThrow(source);
      return compileAst(context ? expandModelCalls(ast, context) : ast, source);
    });
    return compiled.run({ params, vars });
  };
}

/** The model expression as a total function of `x`: NaN where it is undefined (gaps, not errors). */
export function modelFunction(model: ModelSpec, params: Params): Fn | undefined {
  const source = model.expr;
  if (source === undefined) return undefined;
  const compiled = compileCached(`model#${source}`, () => compileAst(parseOrThrow(source), source));
  return (x) => {
    const result = compiled.safeRun({ params, vars: { x } });
    return result.ok ? result.value : Number.NaN;
  };
}

/** Same as `modelFunction` for an arbitrary curve expression (`of`) that may call the model. */
export function expressionFunction(evaluate: ExpressionEvaluator): (source: string) => Fn {
  return (source) => (x) => {
    try {
      return evaluate(source, { x });
    } catch {
      return Number.NaN;
    }
  };
}
