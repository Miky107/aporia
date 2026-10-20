import type { JsonSchema } from "../domain/json.js";
import type { OutputSpec, StructuredStrategy, SystemBlock } from "../domain/request.js";

const SCHEMA_IN_PROMPT: ReadonlySet<StructuredStrategy> = new Set(["json-object", "prompted"]);

export const forcedToolName = (taskId: string): string => `emit_${taskId.split(".").join("_")}`;

export function jsonOutputSpec(strategy: StructuredStrategy, taskId: string, schema: JsonSchema): OutputSpec {
  return { kind: "json", strategy, name: strategy === "forced-tool" ? forcedToolName(taskId) : taskId.split(".").join("_"), schema };
}

/** Strategies without native schema enforcement carry the schema in a fixed, cacheable system block. */
export function schemaBlocks(strategy: StructuredStrategy, schema: JsonSchema): readonly SystemBlock[] {
  if (!SCHEMA_IN_PROMPT.has(strategy)) return [];
  const text = `Respond with a single JSON object that conforms to this JSON Schema, and nothing else (no prose, no code fences):\n${JSON.stringify(schema)}`;
  return [{ text, cache: true }];
}
