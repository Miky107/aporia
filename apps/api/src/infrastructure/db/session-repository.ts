import { EntityNotFoundError, type Session as DbSession, type Repositories } from "@aporia/db";
import { DomainError } from "../../domain/errors.js";
import type { Session } from "../../domain/session/session.js";
import type { SessionRepository } from "../../ports/repositories.js";
import type { Directory } from "./directory.js";

function seen(directory: Directory, row: DbSession): Session {
  directory.rememberSession(row.id, row.learnerId);
  return {
    id: row.id,
    threadId: row.threadId,
    ownerId: row.learnerId,
    createdAt: row.startedAt,
    endedAt: row.endedAt,
  };
}

export function createSessionRepository(
  repos: Repositories,
  directory: Directory,
): SessionRepository {
  return {
    start: async (ownerId, threadId) =>
      seen(
        directory,
        await repos.sessions.start(ownerId, {
          threadId,
          projectId: null,
          contractId: null,
          mode: "learn",
          autonomy: null,
        }),
      ),
    findById: async (ownerId, sessionId) => {
      const row = await repos.sessions.findById(ownerId, sessionId);
      return row === null ? undefined : seen(directory, row);
    },
    listByThread: async (ownerId, threadId) =>
      (await repos.sessions.listByThread(ownerId, threadId)).map((row) => seen(directory, row)),
    end: async (ownerId, sessionId) => {
      try {
        return seen(directory, await repos.sessions.end(ownerId, sessionId, null));
      } catch (error) {
        // The db adapter refuses to end a session twice; a concurrent end is a conflict, not a server error.
        if (error instanceof EntityNotFoundError)
          throw new DomainError("conflict", "session has already ended");
        throw error;
      }
    },
  };
}
