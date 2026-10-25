import { compile, freeVariables } from "@aporia/core";
import type { StageNode } from "../schema.js";
import { NUMERIC_PROPERTIES } from "../resolve/property-names.js";
const cache = new WeakMap<StageNode, ReadonlyMap<string, ReadonlySet<string>>>();
/** Parameter ownership is inferred only from explicit property expressions. */
export function parameterProperties(node: StageNode, changed: ReadonlySet<string>): string[] {
  let properties = cache.get(node);
  if (!properties) {
    const entries = [...NUMERIC_PROPERTIES, "value", "affine", "points"] as const;
    properties = new Map(
      entries.map((key) => [
        key,
        references(node[key], (NUMERIC_PROPERTIES as readonly string[]).includes(key)),
      ]),
    );
    if (node.text !== undefined)
      properties = new Map(properties).set(
        "text",
        new Set([...node.text.matchAll(/\{([A-Za-z][\w]*)\}/g)].flatMap((m) => m[1] ?? [])),
      );
    cache.set(node, properties);
  }
  return [...properties]
    .filter(([, names]) => [...names].some((n) => changed.has(n)))
    .map(([key]) => key);
}
function references(value: unknown, viewportLocals: boolean): ReadonlySet<string> {
  const names = new Set<string>();
  for (const source of [value].flat(4)) {
    if (typeof source !== "string") continue;
    const expression = compile(source);
    if (!expression.ok) throw new Error(`stage expression: ${expression.error.message}`);
    expression.value.params.forEach((name) => names.add(name));
    freeVariables(expression.value.ast, true).forEach((name) => {
      if (!viewportLocals || !["viewportWidth", "viewportHeight"].includes(name)) names.add(name);
    });
  }
  return names;
}
