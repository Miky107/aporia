import { DomainError, notFound } from "../domain/errors.js";
import type { Session } from "../domain/session/session.js";
import type { SessionRepository } from "../ports/repositories.js";
import type { ThreadService } from "./thread-service.js";

export interface SessionService {
  start(ownerId: string, threadId: string): Promise<Session>;
  requireOwned(ownerId: string, sessionId: string): Promise<Session>;
  listByThread(ownerId: string, threadId: string): Promise<readonly Session[]>;
  end(ownerId: string, sessionId: string): Promise<Session>;
}

/**
 * `afterEnd` runs once a session has ended; the notebook hangs the thread summary job here. The session stays ended
 * even when the hook throws.
 */
export function createSessionService(
  sessions: SessionRepository,
  threads: ThreadService,
  afterEnd?: (ended: Session) => Promise<void>,
): SessionService {
  const requireOwned = async (ownerId: string, sessionId: string): Promise<Session> => {
    const session = await sessions.findById(ownerId, sessionId);
    if (session === undefined) throw notFound("session");
    return session;
  };
  return {
    start: async (ownerId, threadId) => {
      const thread = await threads.require(ownerId, threadId);
      // ADR-024: an archived thread keeps its content but accepts no new sessions.
      if (thread.state === "archived") throw new DomainError("conflict", "thread is archived");
      return sessions.start(ownerId, threadId);
    },
    requireOwned,
    listByThread: async (ownerId, threadId) => {
      await threads.require(ownerId, threadId);
      return sessions.listByThread(ownerId, threadId);
    },
    end: async (ownerId, sessionId) => {
      const session = await requireOwned(ownerId, sessionId);
      if (session.endedAt !== null) throw new DomainError("conflict", "session has already ended");
      const ended = await sessions.end(ownerId, sessionId);
      await afterEnd?.(ended);
      return ended;
    },
  };
}
