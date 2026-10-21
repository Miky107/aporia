import type { Session as SessionView, Thread as ThreadView } from "@aporia/core/generated";
import type { Session } from "../domain/session/session.js";
import type { Thread } from "../domain/thread/thread.js";

/** Wire shape of a thread (generated `ThreadSchema`). Optional members are omitted, never sent as undefined. */
export function threadView(thread: Thread): ThreadView {
  return {
    id: thread.id,
    title: thread.title,
    lang: thread.lang,
    mode: thread.mode,
    modeSource: thread.modeSource,
    state: thread.state,
    lastMomentId: thread.lastMomentId,
    createdAt: thread.createdAt.toISOString(),
    updatedAt: thread.updatedAt.toISOString(),
  };
}

/** Wire shape of a session (generated `SessionSchema`). `endedAt` is null while the session is open. */
export function sessionView(session: Session): SessionView {
  return {
    id: session.id,
    threadId: session.threadId,
    startedAt: session.createdAt.toISOString(),
    endedAt: session.endedAt?.toISOString() ?? null,
  };
}
