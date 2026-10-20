import type { Thread as DbThread, Repositories } from "@aporia/db";
import type { Thread } from "../../domain/thread/thread.js";
import { DEFAULT_LANG, THREAD_TITLE_MAX } from "../../domain/thread/thread.js";
import { truncate } from "../../domain/text.js";
import type { ThreadRepository } from "../../ports/repositories.js";
import type { ThreadProfiles } from "../shared/thread-profiles.js";
import type { Directory } from "./directory.js";

interface ThreadDeps {
  readonly repos: Repositories;
  readonly directory: Directory;
  readonly profiles: ThreadProfiles;
}

function toDomain(row: DbThread, ownerId: string, profiles: ThreadProfiles): Thread {
  const profile = profiles.find(row.id);
  return {
    id: row.id,
    ownerId,
    title: row.title,
    goal: profile?.goal ?? row.title,
    lang: profile?.lang ?? DEFAULT_LANG,
    mode: row.mode,
    state: row.state,
    lastMomentId: row.lastMomentId,
    createdAt: row.createdAt,
    updatedAt: row.createdAt,
  };
}

/** Maps, registers the thread in the directory and, when unknown, in the profile registry. */
function seen(deps: ThreadDeps, row: DbThread, ownerId: string): Thread {
  deps.directory.rememberThread(row.id, { ownerId, contractId: row.contractId });
  if (deps.profiles.find(row.id) === undefined) {
    deps.profiles.remember(row.id, { goal: row.title, lang: DEFAULT_LANG, mode: row.mode });
  }
  return toDomain(row, ownerId, deps.profiles);
}

export function createThreadRepository(deps: ThreadDeps): ThreadRepository {
  return {
    create: async ({ ownerId, goal, lang }) => {
      const row = await deps.repos.threads.create(ownerId, {
        title: truncate(goal, THREAD_TITLE_MAX),
        mode: "learn",
        contractId: null,
        experimentArm: null,
      });
      deps.profiles.remember(row.id, { goal, lang, mode: row.mode });
      return seen(deps, row, ownerId);
    },
    findById: async (ownerId, threadId) => {
      const row = await deps.repos.threads.findById(ownerId, threadId);
      return row === null ? undefined : seen(deps, row, ownerId);
    },
    listByOwner: async (ownerId) => {
      const rows = await deps.repos.threads.listByLearner(ownerId);
      return rows.map((row) => seen(deps, row, ownerId));
    },
    archive: async (ownerId, threadId) => {
      await deps.repos.threads.archive(ownerId, threadId);
    },
  };
}
