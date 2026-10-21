import { chosenStance, pendingStance, type ContextStore } from "@aporia/tutor";
import type { ThreadMode } from "../domain/thread/thread.js";

/** A stance the person picks, or `auto` to hand it back to the tutor's reading (ADR-035). */
export type StanceChoice = ThreadMode | "auto";

/** Where a person's stance choice lands: the tutor's projection, which keeps it until they change it again. */
export interface ThreadStances {
  choose(threadId: string, choice: StanceChoice): Promise<void>;
}

/** Records the choice as a tutor context event; the profiled store moves the thread mode and persists it. */
export function createContextStances(context: ContextStore): ThreadStances {
  return {
    choose: async (threadId, choice) => {
      const state = await context.load(threadId);
      const prior = state.engine?.stance ?? pendingStance(state.mode);
      await context.record(threadId, { kind: "stance", stance: chosenStance(prior, choice) });
    },
  };
}
