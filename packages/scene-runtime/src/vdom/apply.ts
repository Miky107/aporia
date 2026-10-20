import { childKeys } from "./keys.js";
import type { PatchOp, Path } from "./patch.js";
import type { VChild, VNode } from "./vnode.js";

function without<T>(record: Readonly<Record<string, T>>, name: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== name));
}

function reorder(children: readonly VChild[], keys: readonly string[]): VChild[] {
  const byKey = new Map(childKeys(children).map((key, i) => [key, children[i]]));
  return keys.flatMap((key) => {
    const child = byKey.get(key);
    return child === undefined ? [] : [child];
  });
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
    case "reorder":
      return { ...node, children: reorder(node.children, op.keys) };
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

/** Applies ops produced by `patch` (tests use it to prove the diff is faithful). O(ops * (depth + siblings)). */
export function applyPatch(tree: VNode, ops: readonly PatchOp[]): VNode {
  const result = ops.reduce<VChild>((acc, op) => applyAt(acc, op.path, op), tree);
  if (typeof result === "string") throw new Error("patch replaced the root with text");
  return result;
}
