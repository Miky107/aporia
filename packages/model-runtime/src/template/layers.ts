import type { SystemBlock } from "../domain/request.js";
import type { PromptLayers } from "./template.js";

const block = (text: string | undefined, cache: boolean): readonly SystemBlock[] =>
  text === undefined || text === "" ? [] : [{ text, cache }];

/**
 * Cache policy for the system prompt (RFC §3), stable to volatile:
 * A `prefix` (shared fragments), B instructions with the schema instruction, and C `stable` context are cache
 * breakpoints; D `state` is not. Empty layers emit no block, so a breakpoint never lands on an empty string.
 */
export function layeredSystem(
  layers: PromptLayers,
  schemaInstruction?: string,
): readonly SystemBlock[] {
  const instructions = [layers.instructions, schemaInstruction]
    .filter((t): t is string => t !== undefined && t !== "")
    .join("\n\n");
  return [
    ...block(layers.prefix, true),
    ...block(instructions, true),
    ...block(layers.stable, true),
    ...block(layers.state, false),
  ];
}
