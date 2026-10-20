import type { SchemaNode } from "./types.js";

function isObjectSchema(node: SchemaNode): boolean {
  return node.type === "object" || (node.type === undefined && node.properties !== undefined);
}

/**
 * Merges `allOf` parts that are all object schemas into one object schema.
 * Strictness (`additionalProperties: false`) of a part is dropped: a part that forbids extra keys would
 * otherwise reject the properties contributed by its siblings (e.g. the SSE envelope next to a strict Moment).
 * Returns undefined when any part is not an object schema.
 */
export function mergeObjectSchemas(parts: readonly SchemaNode[]): SchemaNode | undefined {
  if (!parts.every(isObjectSchema)) return undefined;
  return {
    type: "object",
    properties: Object.assign({}, ...parts.map((part) => part.properties ?? {})) as Record<string, SchemaNode>,
    required: [...new Set(parts.flatMap((part) => part.required ?? []))],
  };
}
