import { BLOCKS_CHARS_PER_TOKEN, PROMPTS, type PromptId } from "@aporia/core/generated";

/** A task's input budget in characters: its contract's contextBudgetTokens at the contract's chars per token. */
export function promptCharBudget(id: PromptId): number {
  const tokens = PROMPTS[id].run["contextBudgetTokens"];
  if (typeof tokens !== "number") throw new Error(`${id} declares no contextBudgetTokens`);
  return tokens * BLOCKS_CHARS_PER_TOKEN;
}
