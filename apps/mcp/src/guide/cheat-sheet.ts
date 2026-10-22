// Markdown lines that describe primitives for the assistant, generated from the catalog meta (never hand-written).
import type { PrimitiveType } from "@aporia/core/generated";
import { primitiveEntry, type PrimitiveEntry } from "../scenes/registry.js";

const MAX_PROPS = 12;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A short hint for a prop: its enum values when it has them, otherwise its JSON Schema type. */
const valueHint = (schema: unknown): string => {
  if (!isRecord(schema)) return "valor";
  const values = schema["enum"];
  if (Array.isArray(values))
    return values
      .filter((v): v is string | number => typeof v === "string" || typeof v === "number")
      .join("|");
  const type = schema["type"];
  return typeof type === "string" ? type : "valor";
};

const propsLine = (entry: PrimitiveEntry): string => {
  const shown = entry.props
    .slice(0, MAX_PROPS)
    .map((name) => `${name} (${valueHint(entry.meta.props[name])})`);
  const rest = entry.props.length - shown.length;
  return [...shown, ...(rest > 0 ? [`… +${String(rest)}`] : [])].join(", ");
};

/** Two lines per primitive: type, engine, layer and family with its description, then its props. Unknown types are skipped. */
export function cheatSheet(types: readonly PrimitiveType[]): string[] {
  return types.flatMap((type) => {
    const entry = primitiveEntry(type);
    if (entry === undefined) return [];
    return [
      `- \`${entry.type}\` (${entry.engine}, capa ${String(entry.layer)}, ${entry.family}): ${entry.description}`,
      `  Props: ${propsLine(entry)}`,
    ];
  });
}
