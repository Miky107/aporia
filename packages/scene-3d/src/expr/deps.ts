import type { Scope } from "../api.js";
import type { PathedObject, Space3dObject } from "../scene/spec.js";
import { compiled } from "./evaluate.js";

/** Keys whose strings are names or text, never expressions. `children` are indexed as objects of their own. */
const NOT_EXPRESSIONS: ReadonlySet<string> = new Set([
  "id",
  "shape",
  "label",
  "material",
  "text",
  "el",
  "caption",
  "children",
]);

/** Scope name → spec paths of the objects whose own expressions read it. */
export type DependencyIndex = ReadonlyMap<string, readonly string[]>;

const isRecord = (v: unknown): v is Readonly<Record<string, unknown>> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Every expression source inside a value, skipping names, text and child objects. */
function sources(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return (value as unknown[]).flatMap(sources);
  if (!isRecord(value)) return [];
  return Object.entries(value).flatMap(([key, v]) => (NOT_EXPRESSIONS.has(key) ? [] : sources(v)));
}

/** Scope names one object's own expressions read (a local such as `x` is an extra name, which is harmless). */
export function namesRead(object: Space3dObject, path: string): Set<string> {
  const names = new Set<string>();
  for (const source of sources(object)) {
    const expr = compiled(source, path);
    for (const name of [...expr.params, ...expr.variables]) names.add(name);
  }
  return names;
}

/** Built once at mount, so `update` looks names up instead of scanning objects. O(expression length). */
export function buildDependencyIndex(objects: readonly PathedObject[]): DependencyIndex {
  const index = new Map<string, string[]>();
  for (const { object, path } of objects) {
    for (const name of namesRead(object, path)) {
      const hit = index.get(name);
      if (hit) hit.push(path);
      else index.set(name, [path]);
    }
  }
  return index;
}

/** Names whose value differs between two scopes, including names present in only one of them. O(keys). */
export function changedNames(before: Scope, after: Scope): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys].filter((key) => !Object.is(before[key], after[key]));
}

/** Paths of the objects that read a changed name, each once. O(affected objects). */
export function affectedPaths(index: DependencyIndex, names: readonly string[]): string[] {
  return [...new Set(names.flatMap((name) => index.get(name) ?? []))];
}
