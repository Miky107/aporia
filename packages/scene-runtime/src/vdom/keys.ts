import type { VChild } from "./vnode.js";

/** Explicit identity of an element: `data-key`, else the primitive id, else a layer name. */
export function explicitKey(child: VChild): string | undefined {
  if (typeof child === "string") return undefined;
  const { attrs } = child;
  const key = attrs["data-key"] ?? attrs["data-id"] ?? attrs["data-layer"];
  return key === undefined ? undefined : String(key);
}

/** True when at least one child carries an explicit key (otherwise the list is an unkeyed homogeneous run). */
export const isKeyed = (children: readonly VChild[]): boolean => children.some((c) => explicitKey(c) !== undefined);

const pseudo = (child: VChild): string => (typeof child === "string" ? "~text" : `~${child.tag}`);

/**
 * Unique key of every child: explicit keys as written, the rest as `~tag` (or `~text`); repeats get `#n` suffixes by
 * order of appearance, so reordering keyed siblings never renames the others. O(n).
 */
export function childKeys(children: readonly VChild[]): string[] {
  const seen = new Map<string, number>();
  return children.map((child) => {
    const base = explicitKey(child) ?? pseudo(child);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}#${String(count)}`;
  });
}
