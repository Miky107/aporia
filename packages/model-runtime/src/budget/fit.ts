import type { AssembledContext, ContextBlock } from "../domain/context.js";

export interface FitResult {
  readonly context: AssembledContext;
  readonly trimmed: readonly string[];
}

/**
 * Drops blocks until `overflowChars` are covered. The highest priority number goes first (blocks.yaml: "a higher
 * number is dropped first"), equal priorities keep their order, and priority 0 is never trimmed.
 * O(b log b), once per invocation.
 */
export function trimContext(context: AssembledContext, overflowChars: number): FitResult {
  if (overflowChars <= 0) return { context, trimmed: [] };
  const byDropOrder: readonly ContextBlock[] = context.blocks
    .filter((b) => b.priority > 0)
    .sort((a, b) => b.priority - a.priority);
  const dropped = new Set<string>();
  let freed = 0;
  for (const block of byDropOrder) {
    if (freed >= overflowChars) break;
    dropped.add(block.id);
    freed += block.chars;
  }
  return {
    context: { blocks: context.blocks.filter((b) => !dropped.has(b.id)) },
    trimmed: [...dropped],
  };
}
