import { flattenInterval, resolveCall, valueArgs } from "./analysis.js";
import type { BinaryNode, CallNode, Node, NodeKind, NodeOf } from "./ast.js";
import { ExprError } from "./errors.js";
import {
  DIMENSIONLESS,
  dimDiv,
  dimEquals,
  dimIsDimensionless,
  dimMul,
  dimPow,
  parseUnit,
  type Dim,
} from "./units.js";

export interface DimensionEnv {
  /** Dimensions of free variables; unlisted names are dimensionless. */
  readonly vars?: Readonly<Record<string, Dim>>;
  /** Dimensions of `$params`; unlisted names are dimensionless. */
  readonly params?: Readonly<Record<string, Dim>>;
}

const mismatch = (message: string): ExprError => new ExprError("unit_mismatch", message);

function requireSame(a: Dim, b: Dim, op: string): Dim {
  if (!dimEquals(a, b)) throw mismatch(`cannot apply '${op}' to different units`);
  return a;
}

/** Constant exponent of `x ^ k`, if `k` is a plain (possibly negated) number literal. */
function literalExponent(node: Node): number | undefined {
  if (node.kind === "num" && node.unit === undefined) return node.value;
  if (node.kind !== "unary") return undefined;
  const inner = literalExponent(node.operand);
  return inner === undefined || node.op === "+" ? inner : -inner;
}

function powerDimension(node: BinaryNode, base: Dim, exponent: Dim): Dim {
  if (!dimIsDimensionless(exponent)) throw mismatch("exponent must be dimensionless");
  if (dimIsDimensionless(base)) return DIMENSIONLESS;
  const k = literalExponent(node.right);
  if (k === undefined) throw mismatch("a unit-bearing base needs a literal exponent");
  return dimPow(base, k);
}

const ARITHMETIC: Readonly<Record<string, (node: BinaryNode, l: Dim, r: Dim) => Dim>> = {
  "+": (_, l, r) => requireSame(l, r, "+"),
  "-": (_, l, r) => requireSame(l, r, "-"),
  "%": (_, l, r) => requireSame(l, r, "%"),
  "*": (_, l, r) => dimMul(l, r),
  "/": (_, l, r) => dimDiv(l, r),
  "^": powerDimension,
};

/** `&&` and `||` combine truth values (0/1) of any unit, e.g. `$v > 2 'm/s' && $t < 3 's'`. */
const LOGICAL: ReadonlySet<string> = new Set(["&&", "||"]);

function binaryDimension(node: BinaryNode, l: Dim, r: Dim): Dim {
  const rule = ARITHMETIC[node.op];
  if (rule) return rule(node, l, r);
  if (LOGICAL.has(node.op)) return DIMENSIONLESS;
  requireSame(l, r, node.op);
  return DIMENSIONLESS;
}

function callDimension(
  node: CallNode,
  env: DimensionEnv,
  infer: (n: Node, e: DimensionEnv) => Dim,
): Dim {
  const resolved = resolveCall(node);
  const args = valueArgs(node, resolved);
  const rest = args.slice(1);
  if (resolved.def.kind === "scalar") return resolved.def.dim(args.map((a) => infer(a, env)));
  const restDims = rest.flatMap(flattenInterval).map((a) => infer(a, env));
  const variable = resolved.variable ?? "";
  const inner: DimensionEnv = {
    ...env,
    vars: { ...env.vars, [variable]: restDims[0] ?? DIMENSIONLESS },
  };
  const body = args[0];
  return resolved.def.dim([body ? infer(body, inner) : DIMENSIONLESS, ...restDims]);
}

type Inferrers = {
  readonly [K in NodeKind]: (
    n: NodeOf<K>,
    env: DimensionEnv,
    infer: (n: Node, e: DimensionEnv) => Dim,
  ) => Dim;
};

const INFERRERS: Inferrers = {
  num: (n) => (n.unit === undefined ? DIMENSIONLESS : parseUnit(n.unit).dim),
  ident: (n, env) => env.vars?.[n.name] ?? DIMENSIONLESS,
  param: (n, env) => env.params?.[n.name] ?? DIMENSIONLESS,
  unary: (n, env, infer) => infer(n.operand, env),
  binary: (n, env, infer) => binaryDimension(n, infer(n.left, env), infer(n.right, env)),
  call: callDimension,
  cond: (n, env, infer) => {
    infer(n.test, env);
    return requireSame(infer(n.then, env), infer(n.otherwise, env), "if");
  },
  interval: (n, env, infer) => requireSame(infer(n.lo, env), infer(n.hi, env), "[a, b]"),
};

/** Dimension of an expression; throws unit_mismatch / arity / unknown_identifier. */
export function inferDimension(node: Node, env: DimensionEnv = {}): Dim {
  return (INFERRERS[node.kind] as (n: Node, e: DimensionEnv, i: typeof inferDimension) => Dim)(
    node,
    env,
    inferDimension,
  );
}
