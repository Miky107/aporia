import type { StageNode } from "./schema.js";
/** Explicit author identities are shared by anchors, correspondences and presentation tracks. */
export function nodeParts(node: StageNode): readonly string[] {
  if (node.kind === "matrix")
    return (node.values ?? []).flatMap((row, i) =>
      row.map((_, j) => `cell_${String(i)}_${String(j)}`),
    );
  return [...Object.keys(node.parts ?? {}), ...(node.assetParts ?? [])];
}
export function referenceNode(ref: string, nodes: ReadonlyMap<string, StageNode>): StageNode {
  const [id = "", part] = ref.split("."),
    node = nodes.get(id);
  if (!node || (part && !nodeParts(node).includes(part)))
    throw new Error(`unknown stage reference: ${ref}`);
  return node;
}
