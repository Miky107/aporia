// A short, readable shape for a prop's JSON Schema, as the composer needs it: `[{id, label?}]` for an array of objects,
// `force|layered|circular` for an enum, `number|string` for a union, with the limits a composer hits (`sub?: string ≤90`,
// `[…] ≤12`). Generated from the catalog, never written by hand.

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Past this depth an object shows only its field names. */
const MAX_DEPTH = 2;
const MAX_FIELDS = 8;
const MAX_ENUM = 8;

const enumShape = (values: readonly unknown[]): string => {
  const shown = values
    .filter((v): v is string | number | boolean =>
      ["string", "number", "boolean"].includes(typeof v),
    )
    .map(String);
  return [...shown.slice(0, MAX_ENUM), ...(shown.length > MAX_ENUM ? ["…"] : [])].join("|");
};

const typeShape = (type: unknown): string =>
  Array.isArray(type) ? type.map(String).join("|") : typeof type === "string" ? type : "value";

/** ` ≤N` for the first of these limits a schema node sets (` ×N` for a list of fixed size, as a pair), else nothing. */
const LIMIT_KEYS = ["maxLength", "maxItems"] as const;
const limitOf = (schema: Json): string => {
  const max = LIMIT_KEYS.map((key) => schema[key]).find((v) => typeof v === "number");
  if (typeof max !== "number") return "";
  return schema["minItems"] === max ? ` ×${String(max)}` : ` ≤${String(max)}`;
};

/** Whether a schema node sets a limit worth showing on a leaf field (a string's length, a list's size). */
const hasLimit = (schema: unknown): boolean => isObject(schema) && limitOf(schema) !== "";

/** One field of an object: its name, `?` when optional, and its own shape when it nests or has a limit. */
function fieldShape(name: string, schema: unknown, required: boolean, depth: number): string {
  const mark = required ? "" : "?";
  const nested = isObject(schema) && (schema["type"] === "array" || schema["type"] === "object");
  return (nested && depth < MAX_DEPTH) || hasLimit(schema)
    ? `${name}${mark}: ${shapeOf(schema, depth + 1)}`
    : `${name}${mark}`;
}

function objectShape(schema: Json, depth: number): string {
  const properties = isObject(schema["properties"]) ? schema["properties"] : {};
  const required = new Set(Array.isArray(schema["required"]) ? schema["required"].map(String) : []);
  const names = [...new Set([...required, ...Object.keys(properties)])];
  const fields = names
    .slice(0, MAX_FIELDS)
    .map((name) => fieldShape(name, properties[name], required.has(name), depth));
  const open = names.length > MAX_FIELDS || schema["additionalProperties"] === true;
  if (fields.length === 0) return "object";
  return `{${[...fields, ...(open ? ["…"] : [])].join(", ")}}`;
}

/** The shape of a JSON Schema node. O(size of the schema, bounded by depth). */
export function shapeOf(schema: unknown, depth = 0): string {
  if (!isObject(schema)) return "value";
  if (Array.isArray(schema["enum"])) return enumShape(schema["enum"]);
  if (Array.isArray(schema["oneOf"]))
    return schema["oneOf"].map((s: unknown) => shapeOf(s, depth)).join(" | ");
  if (schema["type"] === "array")
    return `${schema["items"] === undefined ? "array" : `[${shapeOf(schema["items"], depth)}]`}${limitOf(schema)}`;
  if (schema["type"] === "object" || isObject(schema["properties"]))
    return objectShape(schema, depth);
  return `${typeShape(schema["type"])}${limitOf(schema)}`;
}
