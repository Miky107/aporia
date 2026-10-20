import type { Session as DbSession, Repositories } from "@aporia/db";
import type { Session } from "../../domain/session/session.js";
import type { SessionRepository } from "../../ports/repositories.js";
import type { Directory } from "./directory.js";

function seen(directory: Directory, row: DbSession): Session {
  directory.rememberSession(row.id, row.learnerId);
  return { id: row.id, threadId: row.threadId, ownerId: row.learnerId, createdAt: row.startedAt };
}

export function createSessionRepository(repos: Repositories, directory: Directory): SessionRepository {
  return {
    start: async (ownerId, threadId) =>
      seen(
        directory,
        await repos.sessions.start(ownerId, { threadId, projectId: null, contractId: null, mode: "learn", autonomy: null }),
      ),
    findById: async (ownerId, sessionId) => {
      const row = await repos.sessions.findById(ownerId, sessionId);
      return row === null ? undefined : seen(directory, row);
    },
  };
}
