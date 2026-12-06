import { call, ident, interval, num, transform, type Node } from "./ast.js";
import { parse } from "./parser.js";

/** The scene model an expression may refer to implicitly (shorthand used by SceneSpec examples). */
export interface ModelContext {
  readonly expr: Node;
  /** Domain variable of `expr`, normally `x`. */
  readonly variable: string;
  readonly domain?: readonly [number, number];
  /** Names that call the model as a function, e.g. a curve id (`f(x0)`) or `model`. */
  readonly aliases: ReadonlySet<string>;
}

/** Replaces free occurrences of the variable. Not capture-avoiding; model expressions are authored by us. */
export function substituteVariable(node: Node, name: string, replacement: Node): Node {
  return transform(node, (n) => (n.kind === "ident" && n.name === name ? replacement : n));
}

type Domain = readonly [number, number];
type Builder = (
  model: ModelContext,
  domain: Domain | undefined,
  args: readonly Node[],
) => Node | undefined;

const withInterval =
  (name: string): Builder =>
  (m, d, [n]) =>
    d && n ? call(name, [m.expr, ident(m.variable), interval(num(d[0]), num(d[1])), n]) : undefined;

/** Shorthand arities: the model expression, variable and domain are filled in. */
const SHORTHANDS: Readonly<Record<string, { readonly arity: number; readonly build: Builder }>> = {
  riemann_left: { arity: 1, build: withInterval("riemann_left") },
  riemann_right: { arity: 1, build: withInterval("riemann_right") },
  riemann_mid: { arity: 1, build: withInterval("riemann_mid") },
  trapezoid: { arity: 1, build: withInterval("trapezoid") },
  integral: {
    arity: 0,
    build: (m, d) =>
      d ? call("integral", [m.expr, ident(m.variable), num(d[0]), num(d[1])]) : undefined,
  },
  derivative: {
    arity: 1,
    build: (m, _, [at]) => (at ? call("derivative", [m.expr, ident(m.variable), at]) : undefined),
  },
};

function expandShorthand(
  model: ModelContext,
  name: string,
  args: readonly Node[],
): Node | undefined {
  const shorthand = Object.hasOwn(SHORTHANDS, name) ? SHORTHANDS[name] : undefined;
  if (shorthand?.arity !== args.length) return undefined;
  return shorthand.build(model, model.domain, args);
}

function expandNode(model: ModelContext, node: Node): Node {
  if (node.kind === "ident")
    return node.name === "integral" ? (expandShorthand(model, "integral", []) ?? node) : node;
  if (node.kind !== "call") return node;
  const [only] = node.args;
  if (model.aliases.has(node.name) && only && node.args.length === 1) {
    return substituteVariable(model.expr, model.variable, only);
  }
  return expandShorthand(model, node.name, node.args) ?? node;
}

/**
 * Expands implicit-model calls: `f(a)` for a model alias, `riemann_left(n)`, `integral` / `integral()`,
 * `derivative(at)`. Calls that cannot be expanded (e.g. no domain) are left untouched and fail arity later.
 */
export function expandModelCalls(ast: Node, model: ModelContext): Node {
  return transform(ast, (n) => expandNode(model, n));
}

export interface ModelSource {
  readonly expr: string | undefined;
  readonly domain?: readonly number[] | undefined;
  readonly variable?: string;
  readonly aliases: ReadonlySet<string>;
}

/** Parses the model expression into a ModelContext; undefined when there is none or it does not parse. */
export function modelContextFrom(source: ModelSource): ModelContext | undefined {
  if (source.expr === undefined) return undefined;
  const parsed = parse(source.expr);
  if (!parsed.ok) return undefined;
  const [lo, hi] = source.domain ?? [];
  const domain = lo !== undefined && hi !== undefined ? ([lo, hi] as const) : undefined;
  return {
    expr: parsed.value,
    variable: source.variable ?? "x",
    aliases: source.aliases,
    ...(domain ? { domain } : {}),
  };
}
