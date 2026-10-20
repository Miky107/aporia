import { childKeys, isKeyed } from "./keys.js";
import type { AttrValue, VChild, VNode } from "./vnode.js";

/** Child indices from the root; `[]` is the root itself. */
export type Path = readonly number[];

export type PatchOp =
  | { readonly op: "replace"; readonly path: Path; readonly node: VChild }
  | { readonly op: "set"; readonly path: Path; readonly name: string; readonly value: AttrValue }
  | { readonly op: "unset"; readonly path: Path; readonly name: string }
  | { readonly op: "insert"; readonly path: Path; readonly index: number; readonly node: VChild }
  | { readonly op: "remove"; readonly path: Path; readonly index: number }
  /** Rearranges the children to the order of `keys` (see `childKeys`); the keys are exactly the current children. */
  | { readonly op: "reorder"; readonly path: Path; readonly keys: readonly string[] };

/** O(attrs of both nodes). */
function diffAttrs(prev: VNode["attrs"], next: VNode["attrs"], path: Path): PatchOp[] {
  const sets = Object.entries(next)
    .filter(([name, value]) => prev[name] !== value)
    .map(([name, value]): PatchOp => ({ op: "set", path, name, value }));
  const unsets = Object.keys(prev)
    .filter((name) => !Object.hasOwn(next, name))
    .map((name): PatchOp => ({ op: "unset", path, name }));
  return [...sets, ...unsets];
}

/** Unkeyed homogeneous runs (polyline points, ticks): matched by position. O(n). */
function diffByIndex(prev: readonly VChild[], next: readonly VChild[], path: Path): PatchOp[] {
  const common = Math.min(prev.length, next.length);
  const shared = next.slice(0, common).flatMap((child, i) => diffNode(prev[i] ?? child, child, [...path, i]));
  const removes = prev.slice(common).map((_, k): PatchOp => ({ op: "remove", path, index: prev.length - 1 - k }));
  const inserts = next.slice(common).map((node, k): PatchOp => ({ op: "insert", path, index: common + k, node }));
  return [...shared, ...removes, ...inserts];
}

const inSameOrder = (kept: readonly string[], target: readonly string[]): boolean => kept.every((key, i) => key === target[i]);

/**
 * Keyed reconciliation: removals (highest index first), one `reorder` if the kept children changed relative order,
 * insertions (ascending final index), then recursion into kept pairs. O(n) in the children count, plus the diff of
 * every kept pair whose reference changed (shared references cost O(1)).
 */
function diffKeyed(prev: readonly VChild[], next: readonly VChild[], path: Path): PatchOp[] {
  const prevKeys = childKeys(prev);
  const nextKeys = childKeys(next);
  const nextSet = new Set(nextKeys);
  const prevSet = new Set(prevKeys);
  const removes = prevKeys
    .map((key, index) => ({ key, index }))
    .filter(({ key }) => !nextSet.has(key))
    .reverse()
    .map(({ index }): PatchOp => ({ op: "remove", path, index }));
  const keptPrev = prevKeys.filter((key) => nextSet.has(key));
  const keptTarget = nextKeys.filter((key) => prevSet.has(key));
  const reorder: PatchOp[] = inSameOrder(keptPrev, keptTarget) ? [] : [{ op: "reorder", path, keys: keptTarget }];
  const prevByKey = new Map(prevKeys.map((key, i) => [key, prev[i]]));
  const inserts: PatchOp[] = [];
  const nested: PatchOp[] = [];
  next.forEach((node, j) => {
    const old = prevByKey.get(nextKeys[j] ?? "");
    if (old === undefined) inserts.push({ op: "insert", path, index: j, node });
    else nested.push(...diffNode(old, node, [...path, j]));
  });
  return [...removes, ...reorder, ...inserts, ...nested];
}

function diffChildren(prev: readonly VChild[], next: readonly VChild[], path: Path): PatchOp[] {
  if (prev === next) return [];
  return isKeyed(prev) || isKeyed(next) ? diffKeyed(prev, next, path) : diffByIndex(prev, next, path);
}

function diffNode(prev: VChild, next: VChild, path: Path): PatchOp[] {
  if (prev === next) return [];
  if (typeof prev === "string" || typeof next === "string") return [{ op: "replace", path, node: next }];
  if (prev.tag !== next.tag) return [{ op: "replace", path, node: next }];
  return [...diffAttrs(prev.attrs, next.attrs, path), ...diffChildren(prev.children, next.children, path)];
}

/**
 * Minimal ops turning `prev` into `next`. Children are matched by `data-key`/`data-id` when any sibling has one, by
 * index inside unkeyed runs; identical references emit nothing in O(1). Applying the ops with `applyPatch` yields a
 * tree equal to `next`.
 */
export function patch(prev: VNode, next: VNode): PatchOp[] {
  return diffNode(prev, next, []);
}
