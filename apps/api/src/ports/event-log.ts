import type { SessionEvent, SessionEventDraft } from "../domain/events/event.js";

export interface EventLog {
  /** Assigns the next per-session `seq` and persists the event. Seq is monotonic and gap-free per session. */
  append(draft: SessionEventDraft): Promise<SessionEvent>;
  list(sessionId: string): Promise<readonly SessionEvent[]>;
}
