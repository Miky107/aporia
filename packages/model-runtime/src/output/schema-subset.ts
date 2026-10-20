
type Node = Readonly<Record<string, unknown>>;
const isNode = (v: unknown): v is Node => typeof v === "object" && v !== null && !Array.isArray(v);

const SHAPE_KEYS = ["type", "$ref", "enum", "const", "anyOf", "oneOf", "allOf", "properties", "items"] as const;
const COMBINATORS = ["anyOf", "oneOf", "allOf"] as const;

function objectIsStrict(node: Node): boolean {
  const props = isNode(node["properties"]) ? Object.keys(node["properties"]) : [];
  const required = Array.isArray(node["required"]) ? (node["required"] as readonly unknown[]) : [];
  return node["additionalProperties"] === false && props.every((p) => required.includes(p));
}

function children(node: Node): readonly unknown[] {
  const props = isNode(node["properties"]) ? Object.values(node["properties"]) : [];
  const defs = [node["$defs"], node["definitions"]].flatMap((d) => (isNode(d) ? Object.values(d) : []));
  const items = Array.isArray(node["items"]) ? (node["items"] as readonly unknown[]) : [node["items"]];
  const combined = COMBINATORS.flatMap((k) => (Array.isArray(node[k]) ? (node[k] as readonly unknown[]) : []));
  return [...props, ...defs, ...items, ...combined];
}

/**
 * Strict structured-output subset: every object closed (`additionalProperties:false`) with all properties
 * `required`, and no free-form `{}` schema anywhere. Linear in schema size.
 */
export function isStrictSchemaSubset(schema: unknown): boolean {
  if (schema === undefined) return true;
  if (!isNode(schema)) return false;
  const isObject = schema["type"] === "object" || "properties" in schema;
  if (isObject && !objectIsStrict(schema)) return false;
  if (!SHAPE_KEYS.some((k) => k in schema)) return false;
  return children(schema).every((c) => isStrictSchemaSubset(c));
}
