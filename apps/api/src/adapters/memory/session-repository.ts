import type { Session } from "../../domain/session/session.js";
import type { SessionRepository } from "../../ports/repositories.js";

export function createMemorySessionRepository(): SessionRepository {
  const sessions = new Map<string, Session>();
  return {
    save: (session) => {
      sessions.set(session.id, session);
      return Promise.resolve();
    },
    findById: (id) => Promise.resolve(sessions.get(id)),
  };
}
