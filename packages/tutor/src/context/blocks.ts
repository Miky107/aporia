import { BLOCKS, BLOCKS_CHARS_PER_TOKEN, BLOCKS_KEEP_LAST_TURNS, type ContextBlockDecl, type TaskId } from "@aporia/core/generated";

/**
 * Context blocks come from the generated declaration (contracts/prompts/blocks.yaml, R-07 §4): priority 0 is never
 * trimmed, a higher number is dropped first, and each block is bounded on its own so assembly is O(blocks), not O(history).
 */
export type { ContextBlockDecl as BlockSpec } from "@aporia/core/generated";

export const CHARS_PER_TOKEN = BLOCKS_CHARS_PER_TOKEN;
export const KEEP_LAST_TURNS = BLOCKS_KEEP_LAST_TURNS;

/** Blocks a task receives, in assembly order; computed once per task. */
const BY_TASK = new Map<TaskId, readonly ContextBlockDecl[]>();

export function blocksFor(task: TaskId): readonly ContextBlockDecl[] {
  const hit = BY_TASK.get(task);
  if (hit) return hit;
  const blocks = BLOCKS.filter((b) => b.tasks.includes(task));
  BY_TASK.set(task, blocks);
  return blocks;
}

/** `recent.turns:4` style references of a prompt's `context` list reduced to block ids. */
export const blockIdOf = (ref: string): string => ref.split(":")[0] ?? ref;

export const limitOf = (ref: string): number | undefined => {
  const n = Number(ref.split(":")[1]);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};
