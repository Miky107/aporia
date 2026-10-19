import { notFound } from "../domain/errors.js";
import { createSession, type Session } from "../domain/session/session.js";
import type { Ports } from "../ports/runtime.js";
import type { ThreadService } from "./thread-service.js";

export interface SessionService {
  start(ownerId: string, threadId: string): Promise<Session>;
  requireOwned(ownerId: string, sessionId: string): Promise<Session>;
}

export interface SessionServiceDeps {
  readonly ports: Pick<Ports, "sessions" | "ids" | "clock">;
  readonly threads: ThreadService;
}

export function createSessionService(deps: SessionServiceDeps): SessionService {
  return {
    start: async (ownerId, threadId) => {
      await deps.threads.require(ownerId, threadId);
      const session = createSession({
        id: deps.ports.ids.next(),
        threadId,
        ownerId,
        now: deps.ports.clock.now(),
      });
      await deps.ports.sessions.save(session);
      return session;
    },
    requireOwned: async (ownerId, sessionId) => {
      const session = await deps.ports.sessions.findById(sessionId);
      if (session === undefined || session.ownerId !== ownerId) throw notFound("session");
      return session;
    },
  };
}
