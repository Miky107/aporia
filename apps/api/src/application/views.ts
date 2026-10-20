import type { Thread as ThreadView } from "@aporia/core/generated";
import type { Thread } from "../domain/thread/thread.js";

/** Wire shape of a thread (generated `ThreadSchema`). Optional members are omitted, never sent as undefined. */
export function threadView(thread: Thread): ThreadView {
  return {
    id: thread.id,
    title: thread.title,
    mode: thread.mode,
    state: thread.state,
    lastMomentId: thread.lastMomentId,
    createdAt: thread.createdAt.toISOString(),
  };
}
