import { childrenOf, type CallNode, type IntervalNode, type Node } from "./ast.js";
import { ExprError } from "./errors.js";
import { lookupFunction, type FunctionDef } from "./functions/index.js";
import { EXPRESSION_FUNCTIONS } from "../../generated/expression.js";

/** Identifiers that are always bound; they never count as free variables. */
export const CONSTANTS: Readonly<Record<string, number>> = { pi: Math.PI, e: Math.E };

export interface ResolvedCall {
  readonly def: FunctionDef;
  /** Bound variable name for binder functions. */
  readonly variable: string | undefined;
}

const SIGNATURES: ReadonlyMap<string, string> = new Map(
  EXPRESSION_FUNCTIONS.flatMap((f) =>
    f.signature === undefined ? [] : [[f.name, f.signature] as const],
  ),
);

/** O(1) An arity error that shows how the call is written, so a composer fixes it in one try. */
const arityError = (name: string, why: string): ExprError => {
  const signature = SIGNATURES.get(name);
  return new ExprError(
    "arity",
    signature === undefined ? `${name} ${why}` : `${name} ${why}; write ${signature}`,
  );
};

/** Looks up the function and validates arity and argument shape; throws unknown_identifier | arity. */
export function resolveCall(node: CallNode): ResolvedCall {
  const def = lookupFunction(node.name);
  if (!def) throw new ExprError("unknown_identifier", `unknown function '${node.name}'`);
  if (node.args.length !== def.arity) {
    throw arityError(
      node.name,
      `expects ${String(def.arity)} arguments, got ${String(node.args.length)}`,
    );
  }
  if (def.kind === "scalar") return { def, variable: undefined };
  const variable = node.args[1];
  if (variable?.kind !== "ident")
    throw arityError(node.name, "needs a variable name as second argument");
  if (def.intervalArg && node.args[2]?.kind !== "interval") {
    throw arityError(node.name, "needs an interval [a, b] as third argument");
  }
  return { def, variable: variable.name };
}

/** Argument nodes that are evaluated as values (binder arg 1 is a name, not a value). */
export function valueArgs(node: CallNode, resolved: ResolvedCall): readonly Node[] {
  return resolved.variable === undefined ? node.args : node.args.filter((_, i) => i !== 1);
}

/** Flattens a rest argument: an interval contributes its two bounds. */
export const flattenInterval = (arg: Node): readonly Node[] =>
  arg.kind === "interval" ? [arg.lo, arg.hi] : [arg];

type Pick = (n: Node) => string | undefined;

function collect(node: Node, bound: ReadonlySet<string>, out: Set<string>, pick: Pick): void {
  const picked = pick(node);
  if (picked !== undefined && !(node.kind === "ident" && bound.has(picked))) out.add(picked);
  const def = node.kind === "call" ? lookupFunction(node.name) : undefined;
  if (node.kind === "call" && def?.kind === "binder") collectBinder(node, bound, out, pick);
  else
    childrenOf(node).forEach((c) => {
      collect(c, bound, out, pick);
    });
}

/** The variable (second argument) is bound inside the body (first argument) only. */
function collectBinder(
  node: CallNode,
  bound: ReadonlySet<string>,
  out: Set<string>,
  pick: Pick,
): void {
  const [body, variable, ...rest] = node.args;
  const inner = variable?.kind === "ident" ? new Set([...bound, variable.name]) : bound;
  if (body) collect(body, inner, out, pick);
  rest.forEach((c) => {
    collect(c, bound, out, pick);
  });
}

const sorted = (set: ReadonlySet<string>): string[] => [...set].sort();

/** Free identifiers exclude binder variables; optionally retain shadowable constants for cache keys. */
export function freeVariables(ast: Node, includeConstants = false): string[] {
  const out = new Set<string>();
  collect(ast, new Set(), out, (n) =>
    n.kind === "ident" && (includeConstants || !Object.hasOwn(CONSTANTS, n.name))
      ? n.name
      : undefined,
  );
  return sorted(out);
}

/** Names of `$param` references. */
export function referencedParams(ast: Node): string[] {
  const out = new Set<string>();
  collect(ast, new Set(), out, (n) => (n.kind === "param" ? n.name : undefined));
  return sorted(out);
}

/** Static validation: every call is allowlisted with the right arity and intervals appear only where allowed. */
export function checkCalls(ast: Node): void {
  const allowed = new Set<IntervalNode>();
  const visit = (node: Node): void => {
    if (node.kind === "call") markIntervals(node, allowed);
    if (node.kind === "interval" && !allowed.has(node))
      throw new ExprError("syntax", "interval [a, b] not allowed here");
    childrenOf(node).forEach(visit);
  };
  visit(ast);
}

function markIntervals(node: CallNode, allowed: Set<IntervalNode>): void {
  const { def } = resolveCall(node);
  const arg = node.args[2];
  if (def.kind === "binder" && def.intervalArg && arg?.kind === "interval") allowed.add(arg);
}
