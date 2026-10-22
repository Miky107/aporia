import { CONSTANTS, flattenInterval, resolveCall, valueArgs } from "./analysis.js";
import type { BinaryOp, CallNode, Node, NodeKind, NodeOf } from "./ast.js";
import { attempt, ExprError, type Result } from "./errors.js";
import type { BinderFunction, ScalarFunction } from "./functions/index.js";
import { DEADLINE_CHECK_INTERVAL, MAX_DEPTH, MAX_EVAL_MS, MAX_STEPS } from "./limits.js";
import { parseUnit } from "./units.js";

export interface Scope {
  /** Values of `$name` references. */
  readonly params?: Readonly<Record<string, number>>;
  /** Values of free variables such as `x` and `t`. */
  readonly vars?: Readonly<Record<string, number>>;
}

export interface EvalLimits {
  readonly maxDepth?: number;
  /** Wall-clock budget in milliseconds; `Infinity` disables the clock (the step budget still applies). */
  readonly maxEvalMs?: number;
  /** Deterministic budget on evaluation steps. */
  readonly maxSteps?: number;
}

interface Ctx {
  readonly params: Readonly<Record<string, number>>;
  readonly vars: ReadonlyMap<string, number>;
  readonly maxDepth: number;
  readonly maxSteps: number;
  readonly deadline: number;
  readonly clock: { steps: number };
}

type Handlers = { readonly [K in NodeKind]: (n: NodeOf<K>, ctx: Ctx, depth: number) => number };

const domainError = (message: string): ExprError => new ExprError("domain", message);

function finite(value: number, what: string): number {
  if (!Number.isFinite(value)) throw domainError(`${what} is not a finite number`);
  return value;
}

function divide(a: number, b: number): number {
  if (b === 0) throw new ExprError("division_by_zero", "division by zero");
  return a / b;
}

function remainder(a: number, b: number): number {
  if (b === 0) throw new ExprError("division_by_zero", "modulo by zero");
  return a % b;
}

const BINARY_OPS: Readonly<Record<BinaryOp, (a: number, b: number) => number>> = {
  "+": (a, b) => a + b,
  "-": (a, b) => a - b,
  "*": (a, b) => a * b,
  "/": divide,
  "%": remainder,
  "^": (a, b) => a ** b,
  "<": (a, b) => Number(a < b),
  "<=": (a, b) => Number(a <= b),
  ">": (a, b) => Number(a > b),
  ">=": (a, b) => Number(a >= b),
  "==": (a, b) => Number(a === b),
  "!=": (a, b) => Number(a !== b),
  "&&": (a, b) => Number(a !== 0 && b !== 0),
  "||": (a, b) => Number(a !== 0 || b !== 0),
};

function tick(ctx: Ctx, depth: number): void {
  if (depth > ctx.maxDepth)
    throw new ExprError("max_depth", `nesting deeper than ${String(ctx.maxDepth)}`);
  ctx.clock.steps += 1;
  if (ctx.clock.steps > ctx.maxSteps)
    throw new ExprError("timeout", "evaluation exceeded its step budget");
  if (ctx.clock.steps % DEADLINE_CHECK_INTERVAL === 0 && Date.now() > ctx.deadline) {
    throw new ExprError("timeout", "evaluation exceeded its time budget");
  }
}

function evalScalar(node: CallNode, def: ScalarFunction, ctx: Ctx, depth: number): number {
  const args = node.args.map((a) => evalNode(a, ctx, depth + 1));
  return finite(def.fn(...args), node.name);
}

function evalBinder(node: CallNode, def: BinderFunction, ctx: Ctx, depth: number): number {
  const nameArg = node.args[1];
  const variable = nameArg?.kind === "ident" ? nameArg.name : "";
  const [body, ...restArgs] = valueArgs(node, { def, variable });
  const rest = restArgs.flatMap(flattenInterval).map((a) => evalNode(a, ctx, depth + 1));
  const bound = new Map(ctx.vars);
  const inner: Ctx = { ...ctx, vars: bound };
  const f = (v: number): number => {
    bound.set(variable, v);
    return evalNode(body as Node, inner, depth + 1);
  };
  return finite(def.fn(f, rest), node.name);
}

function lookupIdent(name: string, ctx: Ctx): number {
  const bound = ctx.vars.get(name);
  if (bound !== undefined) return bound;
  if (Object.hasOwn(CONSTANTS, name)) return CONSTANTS[name] as number;
  const hint = Object.hasOwn(ctx.params, name) ? `; write $${name} for the parameter` : "";
  throw new ExprError("unknown_identifier", `unknown identifier '${name}'${hint}`);
}

/** `$name` is a param, or else a named value in scope (a derived value computed earlier). */
function lookupParam(name: string, ctx: Ctx): number {
  if (Object.hasOwn(ctx.params, name)) return ctx.params[name] as number;
  const bound = ctx.vars.get(name);
  if (bound !== undefined) return bound;
  const known = Object.keys(ctx.params).map((n) => `$${n}`);
  const hint =
    known.length > 0
      ? `; known: ${known.slice(0, 12).join(", ")}`
      : "; declare it in model.params or model.derived";
  throw new ExprError("unknown_identifier", `unknown parameter '$${name}'${hint}`);
}

/** `a && b` is 0 when a is 0 and `a || b` is 1 when a is non-zero, without evaluating b. */
function shortCircuit(op: BinaryOp, left: number): number | undefined {
  if (op === "&&" && left === 0) return 0;
  if (op === "||" && left !== 0) return 1;
  return undefined;
}

const HANDLERS: Handlers = {
  num: (n) => (n.unit === undefined ? n.value : n.value * parseUnit(n.unit).scale),
  ident: (n, ctx) => lookupIdent(n.name, ctx),
  param: (n, ctx) => lookupParam(n.name, ctx),
  unary: (n, ctx, d) => {
    const v = evalNode(n.operand, ctx, d + 1);
    return n.op === "-" ? -v : v;
  },
  binary: (n, ctx, d) => {
    const left = evalNode(n.left, ctx, d);
    const decided = shortCircuit(n.op, left);
    if (decided !== undefined) return decided;
    const right = evalNode(n.right, ctx, d + 1);
    return finite(BINARY_OPS[n.op](left, right), `'${n.op}'`);
  },
  call: (n, ctx, d) => {
    const { def } = resolveCall(n);
    return def.kind === "scalar" ? evalScalar(n, def, ctx, d) : evalBinder(n, def, ctx, d);
  },
  cond: (n, ctx, d) =>
    evalNode(n.test, ctx, d + 1) !== 0
      ? evalNode(n.then, ctx, d + 1)
      : evalNode(n.otherwise, ctx, d + 1),
  interval: () => {
    throw new ExprError("syntax", "interval [a, b] not allowed here");
  },
};

function evalNode(node: Node, ctx: Ctx, depth: number): number {
  tick(ctx, depth);
  return (HANDLERS[node.kind] as (n: Node, c: Ctx, d: number) => number)(node, ctx, depth);
}

function makeContext(scope: Scope, limits: EvalLimits): Ctx {
  const maxMs = limits.maxEvalMs ?? MAX_EVAL_MS;
  return {
    params: scope.params ?? {},
    vars: new Map(Object.entries(scope.vars ?? {})),
    maxDepth: limits.maxDepth ?? MAX_DEPTH,
    maxSteps: limits.maxSteps ?? MAX_STEPS,
    deadline: Date.now() + maxMs,
    clock: { steps: 0 },
  };
}

/** Evaluates to a finite number or throws a typed ExprError. */
export function evaluateOrThrow(ast: Node, scope: Scope = {}, limits: EvalLimits = {}): number {
  return evalNode(ast, makeContext(scope, limits), 1);
}

/** Total: returns a typed error instead of throwing. */
export function evaluate(ast: Node, scope: Scope = {}, limits: EvalLimits = {}): Result<number> {
  return attempt(() => evaluateOrThrow(ast, scope, limits));
}
