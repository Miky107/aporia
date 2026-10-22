export type ComparisonOp = "<" | "<=" | ">" | ">=" | "==" | "!=";
export type ArithmeticOp = "+" | "-" | "*" | "/" | "%" | "^";
export type LogicalOp = "&&" | "||";
export type BinaryOp = ComparisonOp | ArithmeticOp | LogicalOp;
export type UnaryOp = "-" | "+";

export interface NumNode {
  readonly kind: "num";
  readonly value: number;
  readonly unit?: string;
}
export interface IdentNode {
  readonly kind: "ident";
  readonly name: string;
}
export interface ParamNode {
  readonly kind: "param";
  readonly name: string;
}
export interface UnaryNode {
  readonly kind: "unary";
  readonly op: UnaryOp;
  readonly operand: Node;
}
export interface BinaryNode {
  readonly kind: "binary";
  readonly op: BinaryOp;
  readonly left: Node;
  readonly right: Node;
}
export interface CallNode {
  readonly kind: "call";
  readonly name: string;
  readonly args: readonly Node[];
}
export interface CondNode {
  readonly kind: "cond";
  readonly test: Node;
  readonly then: Node;
  readonly otherwise: Node;
}
/** `[lo, hi]`; only valid as the interval argument of riemann_* and trapezoid. */
export interface IntervalNode {
  readonly kind: "interval";
  readonly lo: Node;
  readonly hi: Node;
}

export type Node =
  NumNode | IdentNode | ParamNode | UnaryNode | BinaryNode | CallNode | CondNode | IntervalNode;
export type NodeKind = Node["kind"];
export type NodeOf<K extends NodeKind> = Extract<Node, { kind: K }>;

export const num = (value: number, unit?: string): NumNode =>
  unit === undefined ? { kind: "num", value } : { kind: "num", value, unit };
export const ident = (name: string): IdentNode => ({ kind: "ident", name });
export const param = (name: string): ParamNode => ({ kind: "param", name });
export const unary = (op: UnaryOp, operand: Node): UnaryNode => ({ kind: "unary", op, operand });
export const binary = (op: BinaryOp, left: Node, right: Node): BinaryNode => ({
  kind: "binary",
  op,
  left,
  right,
});
export const call = (name: string, args: readonly Node[]): CallNode => ({
  kind: "call",
  name,
  args,
});
export const cond = (test: Node, then: Node, otherwise: Node): CondNode => ({
  kind: "cond",
  test,
  then,
  otherwise,
});
export const interval = (lo: Node, hi: Node): IntervalNode => ({ kind: "interval", lo, hi });

/** Direct children in evaluation order. */
const CHILDREN: { readonly [K in NodeKind]: (n: NodeOf<K>) => readonly Node[] } = {
  num: () => [],
  ident: () => [],
  param: () => [],
  unary: (n) => [n.operand],
  binary: (n) => [n.left, n.right],
  call: (n) => n.args,
  cond: (n) => [n.test, n.then, n.otherwise],
  interval: (n) => [n.lo, n.hi],
};

export function childrenOf(node: Node): readonly Node[] {
  return (CHILDREN[node.kind] as (n: Node) => readonly Node[])(node);
}

/** Rebuilds a node with new children (same order as `childrenOf`). */
const REBUILD: { readonly [K in NodeKind]: (n: NodeOf<K>, c: readonly Node[]) => Node } = {
  num: (n) => n,
  ident: (n) => n,
  param: (n) => n,
  unary: (n, [a]) => unary(n.op, a as Node),
  binary: (n, [a, b]) => binary(n.op, a as Node, b as Node),
  call: (n, c) => call(n.name, c),
  cond: (n, [a, b, c]) => cond(a as Node, b as Node, c as Node),
  interval: (n, [a, b]) => interval(a as Node, b as Node),
};

/** Bottom-up rewrite: children are rewritten first, then `fn` sees the rebuilt node. */
export function transform(node: Node, fn: (n: Node) => Node): Node {
  const children = childrenOf(node).map((c) => transform(c, fn));
  return fn((REBUILD[node.kind] as (n: Node, c: readonly Node[]) => Node)(node, children));
}

/**
 * Nesting depth used for the `maxDepth` limit. The left operand of a binary
 * node does not add depth, so long left-associative chains (`a+b+c+...`) are flat.
 */
export function depthOf(node: Node): number {
  if (node.kind === "binary") return Math.max(depthOf(node.left), 1 + depthOf(node.right));
  const kids = childrenOf(node);
  return kids.length === 0 ? 1 : 1 + Math.max(...kids.map(depthOf));
}
