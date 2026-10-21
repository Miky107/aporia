import type { Props } from "../../props/read.js";
import type { Derived } from "../types.js";
import { buildTree } from "./structure.js";

/** O(V) `depth` (edges from the root to the deepest node) and `leaves` (nodes without children), over the whole tree. */
export function deriveTree(props: Props): Derived {
  const tree = buildTree(props);
  return {
    depth: tree.height,
    leaves: tree.order.filter((node) => node.children.length === 0).length,
  };
}
