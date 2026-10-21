import type { RetentionOutcome } from "../retention/grading.js";

/**
 * How the reply to a review answer continues the conversation: clarify asks one closed question, follow_up probes
 * the idea that was missing, move_on closes the item and returns to the thread.
 */
export type ReplyMode = "clarify" | "follow_up" | "move_on";

export function replyModeFor(outcome: RetentionOutcome): ReplyMode {
  if (outcome === "unclear") {
    return "clarify";
  }
  return outcome === "full" ? "move_on" : "follow_up";
}
