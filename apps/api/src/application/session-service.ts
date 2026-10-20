import { notFound } from "../domain/errors.js";
import type { Session } from "../domain/session/session.js";
import type { SessionRepository } from "../ports/repositories.js";
import type { ThreadService } from "./thread-service.js";

export interface SessionService {
  start(ownerId: string, threadId: string): Promise<Session>;
  requireOwned(ownerId: string, sessionId: string): Promise<Session>;
}

export function createSessionService(sessions: SessionRepository, threads: ThreadService): SessionService {
  return {
    start: async (ownerId, threadId) => {
      await threads.require(ownerId, threadId);
      return sessions.start(ownerId, threadId);
    },
    requireOwned: async (ownerId, sessionId) => {
      const session = await sessions.findById(ownerId, sessionId);
      if (session === undefined) throw notFound("session");
      return session;
    },
  };
}
