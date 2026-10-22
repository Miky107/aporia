/** A JSON object read from a primitive's props, before any typing. */
export type Rec = Readonly<Record<string, unknown>>;

export const isRecord = (value: unknown): value is Rec =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** O(n) The objects of an array prop; nothing when it is absent or not an array. */
export const recordsOf = (value: unknown): Rec[] =>
  Array.isArray(value) ? (value as unknown[]).filter(isRecord) : [];

/** O(1) A string prop, or `""`. */
export const textOf = (value: unknown): string => (typeof value === "string" ? value : "");

/** O(n) Positions of the values already seen earlier in the list (every repeat, never its first use). */
export function repeatedAt(values: readonly string[]): ReadonlySet<number> {
  const seen = new Set<string>();
  const at = new Set<number>();
  values.forEach((v, i) => {
    if (seen.has(v)) at.add(i);
    seen.add(v);
  });
  return at;
}

/** One node of a nested tree (illustration parts, space3d objects) with where it sits. */
export interface TreeNode {
  readonly id: string;
  readonly path: string;
  readonly depth: number;
  readonly raw: Rec;
}

/** O(nodes) Every node of a tree of `children`, each right before its children; stops below `maxDepth + 1`. */
export function treeOf(value: unknown, path: string, maxDepth: number, depth = 0): TreeNode[] {
  if (depth > maxDepth + 1) return [];
  return recordsOf(value).flatMap((raw, k) => {
    const here = `${path}[${String(k)}]`;
    const node = { id: textOf(raw["id"]), path: here, depth, raw };
    return [node, ...treeOf(raw["children"], `${here}.children`, maxDepth, depth + 1)];
  });
}

/** space3d sets no nesting limit of its own; walks of its groups stop this deep. */
export const MAX_OBJECT_DEPTH = 8;
