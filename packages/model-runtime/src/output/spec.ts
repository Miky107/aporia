import type { JsonSchema } from "../domain/json.js";
import type { OutputSpec, StructuredStrategy } from "../domain/request.js";
import { canonicalize } from "../registry/hash.js";

const SCHEMA_IN_PROMPT: ReadonlySet<StructuredStrategy> = new Set(["json-object", "prompted"]);

export const forcedToolName = (taskId: string): string => `emit_${taskId.split(".").join("_")}`;

export function jsonOutputSpec(
  strategy: StructuredStrategy,
  taskId: string,
  schema: JsonSchema,
): OutputSpec {
  return {
    kind: "json",
    strategy,
    name: strategy === "forced-tool" ? forcedToolName(taskId) : taskId.split(".").join("_"),
    schema,
  };
}

/**
 * Strategies without native schema enforcement state the schema in the instructions layer (B), so it is cached with them.
 * Canonical JSON keeps the cached bytes identical across processes.
 */
export function schemaInstruction(
  strategy: StructuredStrategy,
  schema: JsonSchema,
): string | undefined {
  if (!SCHEMA_IN_PROMPT.has(strategy)) return undefined;
  return `Respond with a single JSON object that conforms to this JSON Schema, and nothing else (no prose, no code fences):\n${canonicalize(schema)}`;
}
