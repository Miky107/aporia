import { checkCalls, freeVariables, referencedParams } from "./analysis.js";
import type { Node } from "./ast.js";
import { inferDimension, type DimensionEnv } from "./dimensions.js";
import { evaluate, evaluateOrThrow, type EvalLimits, type Scope } from "./evaluator.js";
import { attempt, type Result } from "./errors.js";
import { parseOrThrow } from "./parser.js";
import type { Dim } from "./units.js";

export interface CompileOptions extends EvalLimits {
  /** Units of variables / params, for the dimensional check. Unlisted names are dimensionless. */
  readonly dimensions?: DimensionEnv;
}

export interface CompiledExpression {
  readonly source: string;
  readonly ast: Node;
  readonly variables: readonly string[];
  readonly params: readonly string[];
  /** Dimension of the result (SI exponents over BASE_UNITS). */
  readonly dimension: Dim;
  /** Evaluates, throwing a typed ExprError (code `domain`, `division_by_zero`, ...). */
  readonly run: (scope?: Scope) => number;
  /** Evaluates without throwing. */
  readonly safeRun: (scope?: Scope) => Result<number>;
}

/** Builds the reusable closure from an already-parsed AST; throws on arity/unit errors. */
export function compileAst(ast: Node, source: string, options: CompileOptions = {}): CompiledExpression {
  checkCalls(ast);
  const dimension = inferDimension(ast, options.dimensions);
  const limits: EvalLimits = {
    ...(options.maxDepth === undefined ? {} : { maxDepth: options.maxDepth }),
    ...(options.maxEvalMs === undefined ? {} : { maxEvalMs: options.maxEvalMs }),
    ...(options.maxSteps === undefined ? {} : { maxSteps: options.maxSteps }),
  };
  return {
    source,
    ast,
    variables: freeVariables(ast),
    params: referencedParams(ast),
    dimension,
    run: (scope = {}) => evaluateOrThrow(ast, scope, limits),
    safeRun: (scope = {}) => evaluate(ast, scope, limits),
  };
}

/** Source -> reusable closure. Syntax, arity, unknown-function and unit errors are returned as typed errors. */
export function compile(source: string, options: CompileOptions = {}): Result<CompiledExpression> {
  return attempt(() => compileAst(parseOrThrow(source), source, options));
}
