import type { AssembledContext, ContextBlock } from "../domain/context.js";

export interface FitResult { readonly context: AssembledContext; readonly trimmed: readonly string[] }

/**
 * Drops the lowest-priority blocks (stable) until `overflowChars` are covered. O(b log b), once per invocation.
 */
export function trimContext(context: AssembledContext, overflowChars: number): FitResult {
  if (overflowChars <= 0) return { context, trimmed: [] };
  const byPriority: readonly ContextBlock[] = [...context.blocks].sort((a, b) => a.priority - b.priority);
  const dropped = new Set<string>();
  let freed = 0;
  for (const block of byPriority) {
    if (freed >= overflowChars) break;
    dropped.add(block.id);
    freed += block.chars;
  }
  return { context: { blocks: context.blocks.filter((b) => !dropped.has(b.id)) }, trimmed: [...dropped] };
}
