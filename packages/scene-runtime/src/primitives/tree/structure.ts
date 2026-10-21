import { asString, RenderError, type Props } from "../../props/read.js";
import { recordsOf } from "../shared/records.js";

export interface TreeNode {
  readonly id: string;
  readonly label: string;
  readonly parent: string | undefined;
  /** Child ids in props order. */
  readonly children: readonly string[];
  /** Edges from the root (the root is 0). */
  readonly depth: number;
}

export interface Tree {
  readonly root: string;
  readonly nodes: ReadonlyMap<string, TreeNode>;
  /** Depth-first pre-order from the root, children in props order. */
  readonly order: readonly TreeNode[];
  /** Largest depth in the tree. */
  readonly height: number;
}

interface Entry {
  readonly id: string;
  readonly label: string;
  readonly parent: string | undefined;
}

function entriesOf(props: Props): Entry[] {
  return recordsOf(props["nodes"]).map((record) => {
    const id = record["id"];
    if (typeof id !== "string") throw new RenderError("every tree node needs a string id");
    const parent = record["parent"];
    return {
      id,
      label: asString(record["label"], id),
      parent: typeof parent === "string" ? parent : undefined,
    };
  });
}

function checkEntries(entries: readonly Entry[]): void {
  if (entries.length === 0) throw new RenderError("tree needs at least one node");
  const ids = new Set(entries.map((e) => e.id));
  if (ids.size !== entries.length) throw new RenderError("tree node ids must be unique");
  for (const { parent } of entries) {
    if (parent !== undefined && !ids.has(parent))
      throw new RenderError(`tree parent ${parent} is not a node`);
  }
}

/** The root: the node named by `root`, or the only node without a parent. */
function rootOf(declared: unknown, entries: readonly Entry[]): Entry {
  const parentless = entries.filter((e) => e.parent === undefined);
  if (typeof declared === "string") {
    const named = parentless.find((e) => e.id === declared);
    if (named) return named;
  } else if (parentless.length === 1 && parentless[0]) {
    return parentless[0];
  }
  throw new RenderError(
    "tree needs one root: a node without parent, named by root when several exist",
  );
}

function childrenOf(entries: readonly Entry[]): Map<string, Entry[]> {
  const children = new Map<string, Entry[]>();
  for (const entry of entries) {
    if (entry.parent !== undefined)
      children.set(entry.parent, [...(children.get(entry.parent) ?? []), entry]);
  }
  return children;
}

interface Walked {
  readonly entry: Entry;
  readonly depth: number;
}

/** Pre-order walk from the root. A node is reached only through its unique parent, so this terminates even on cycles. */
function preorder(
  entry: Entry,
  depth: number,
  children: ReadonlyMap<string, readonly Entry[]>,
  out: Walked[],
): void {
  out.push({ entry, depth });
  for (const child of children.get(entry.id) ?? []) preorder(child, depth + 1, children, out);
}

/**
 * The rooted tree of the props, validated: unique ids, parents that exist, one root, and every node reachable
 * from the root (which rules out cycles and stray components). Throws RenderError otherwise. O(V).
 */
export function buildTree(props: Props): Tree {
  const entries = entriesOf(props);
  checkEntries(entries);
  const root = rootOf(props["root"], entries);
  const children = childrenOf(entries);
  const walked: Walked[] = [];
  preorder(root, 0, children, walked);
  if (walked.length !== entries.length)
    throw new RenderError("tree nodes must all connect to the root without cycles");
  const order: TreeNode[] = walked.map(({ entry, depth }) => ({
    id: entry.id,
    label: entry.label,
    parent: entry.parent,
    children: (children.get(entry.id) ?? []).map((child) => child.id),
    depth,
  }));
  return {
    root: root.id,
    nodes: new Map(order.map((node) => [node.id, node] as const)),
    order,
    height: Math.max(...order.map((node) => node.depth)),
  };
}

/** The node with this id; the tree is validated, so a miss is a RenderError rather than a silent gap. */
export function nodeOf(tree: Tree, id: string): TreeNode {
  const node = tree.nodes.get(id);
  if (!node) throw new RenderError(`unknown tree node ${id}`);
  return node;
}
