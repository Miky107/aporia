import type { AttrValue, VChild, VNode } from "./vnode.js";

/** Child indices from the root; `[]` is the root itself. */
export type Path = readonly number[];

export type PatchOp =
  | { readonly op: "replace"; readonly path: Path; readonly node: VChild }
  | { readonly op: "set"; readonly path: Path; readonly name: string; readonly value: AttrValue }
  | { readonly op: "unset"; readonly path: Path; readonly name: string }
  | { readonly op: "insert"; readonly path: Path; readonly index: number; readonly node: VChild }
  | { readonly op: "remove"; readonly path: Path; readonly index: number };

function diffAttrs(prev: VNode["attrs"], next: VNode["attrs"], path: Path): PatchOp[] {
  const sets = Object.entries(next)
    .filter(([name, value]) => prev[name] !== value)
    .map(([name, value]): PatchOp => ({ op: "set", path, name, value }));
  const unsets = Object.keys(prev)
    .filter((name) => !Object.hasOwn(next, name))
    .map((name): PatchOp => ({ op: "unset", path, name }));
  return [...sets, ...unsets];
}

function diffChildren(prev: readonly VChild[], next: readonly VChild[], path: Path): PatchOp[] {
  const common = Math.min(prev.length, next.length);
  const shared = next.slice(0, common).flatMap((child, i) => diffNode(prev[i] ?? child, child, [...path, i]));
  const removes = prev
    .slice(common)
    .map((_, k): PatchOp => ({ op: "remove", path, index: prev.length - 1 - k }));
  const inserts = next.slice(common).map((node, k): PatchOp => ({ op: "insert", path, index: common + k, node }));
  return [...shared, ...removes, ...inserts];
}

function diffNode(prev: VChild, next: VChild, path: Path): PatchOp[] {
  if (typeof prev === "string" || typeof next === "string") {
    return prev === next ? [] : [{ op: "replace", path, node: next }];
  }
  if (prev.tag !== next.tag) return [{ op: "replace", path, node: next }];
  return [...diffAttrs(prev.attrs, next.attrs, path), ...diffChildren(prev.children, next.children, path)];
}

/** Minimal ops turning `prev` into `next`; children are matched by index, equal subtrees emit nothing. */
export function patch(prev: VNode, next: VNode): PatchOp[] {
  return diffNode(prev, next, []);
}

function without<T>(record: Readonly<Record<string, T>>, name: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== name));
}

function editNode(node: VNode, op: PatchOp): VNode {
  switch (op.op) {
    case "set":
      return { ...node, attrs: { ...node.attrs, [op.name]: op.value } };
    case "unset":
      return { ...node, attrs: without(node.attrs, op.name) };
    case "insert":
      return { ...node, children: node.children.toSpliced(op.index, 0, op.node) };
    case "remove":
      return { ...node, children: node.children.toSpliced(op.index, 1) };
    case "replace":
      return node;
  }
}

function applyAt(node: VChild, path: Path, op: PatchOp): VChild {
  const [head, ...rest] = path;
  if (typeof node === "string") return op.op === "replace" ? op.node : node;
  if (head === undefined) return op.op === "replace" ? op.node : editNode(node, op);
  const children = node.children.map((child, i) => (i === head ? applyAt(child, rest, op) : child));
  return { ...node, children };
}

/** Applies ops produced by `patch` (used by painters and by tests to prove the diff is faithful). */
export function applyPatch(tree: VNode, ops: readonly PatchOp[]): VNode {
  const result = ops.reduce<VChild>((acc, op) => applyAt(acc, op.path, op), tree);
  if (typeof result === "string") throw new Error("patch replaced the root with text");
  return result;
}
