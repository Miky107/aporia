import type { Thread, ThreadMode } from "../domain/thread/thread.js";
import type { SessionRepository } from "../ports/repositories.js";
import type { SessionEventStore } from "../ports/session-events.js";
import type { SessionPublisher } from "../ports/session-stream.js";

/** Tells the thread's open tabs that its stance moved outside a turn. */
export interface ThreadModeAnnouncer {
  announce(thread: Thread, previous: Pick<Thread, "mode" | "modeSource">): Promise<void>;
}

export interface ThreadModeAnnouncerDeps {
  readonly sessions: SessionRepository;
  readonly events: SessionEventStore;
  readonly publisher: SessionPublisher;
}

/**
 * A stance the person picks with PATCH /threads/{id} reaches every tab as `thread.mode_changed` on the thread's latest
 * session, with no turnId (asyncapi). A thread with no session has no tab listening, and an unchanged stance says
 * nothing.
 */
export function createThreadModeAnnouncer(deps: ThreadModeAnnouncerDeps): ThreadModeAnnouncer {
  return {
    announce: async (thread, previous) => {
      if (thread.mode === previous.mode && thread.modeSource === previous.modeSource) return;
      const session = (await deps.sessions.listByThread(thread.ownerId, thread.id)).at(-1);
      if (session === undefined) return;
      const event = await deps.events.append(session.id, {
        event: "thread.mode_changed",
        data: {
          mode: thread.mode,
          source: thread.modeSource === "person" ? "person" : "inferred",
          ...(previous.mode === thread.mode
            ? {}
            : { previous: previous.mode satisfies ThreadMode }),
        },
      });
      deps.publisher.publish(session.id, event);
    },
  };
}
