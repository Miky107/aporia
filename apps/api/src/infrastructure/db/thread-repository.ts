import type { Thread as DbThread, Repositories } from "@aporia/db";
import type { Thread } from "../../domain/thread/thread.js";
import { DomainError, notFound } from "../../domain/errors.js";
import { DEFAULT_LANG, DEFAULT_THREAD_MODE, THREAD_TITLE_MAX } from "../../domain/thread/thread.js";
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
    lang: row.lang,
    mode: profile?.mode ?? row.mode,
    modeSource: profile?.modeSource ?? row.modeSource,
    state: row.state,
    lastMomentId: row.lastMomentId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * Keeps the tutor's profile in step with the stored language. The profile's stance is live (the tutor writes it), so
 * a stored row seeds it only for a thread the profile does not know yet. The profile is what the tutor seeds from, so a language
 * set through the db must reach it too. A thread the profile does not know yet gets an entry.
 */
function rememberProfile(deps: ThreadDeps, row: DbThread): void {
  const profile = deps.profiles.find(row.id);
  if (profile === undefined) {
    deps.profiles.remember(row.id, {
      goal: row.title,
      lang: row.lang ?? DEFAULT_LANG,
      mode: row.mode,
      modeSource: row.modeSource,
    });
  } else if (row.lang !== null && row.lang !== profile.lang) {
    deps.profiles.remember(row.id, { ...profile, lang: row.lang });
  }
}

/** Maps, registers the thread in the directory and, when unknown, in the profile registry. */
function seen(deps: ThreadDeps, row: DbThread, ownerId: string): Thread {
  deps.directory.rememberThread(row.id, { ownerId, contractId: row.contractId });
  rememberProfile(deps, row);
  return toDomain(row, ownerId, deps.profiles);
}

/** Writes the changed fields one at a time through the db port. Archiving goes last: an archived thread accepts nothing else. */
async function applyFields(
  deps: ThreadDeps,
  ownerId: string,
  found: DbThread,
  next: Thread,
): Promise<DbThread> {
  const { repos } = deps;
  let current = found;
  if (next.title !== current.title)
    current = await repos.threads.rename(ownerId, next.id, next.title);
  if (next.lang !== null && next.lang !== current.lang)
    current = await repos.threads.setLang(ownerId, next.id, next.lang);
  if (next.state !== "archived" && next.state !== current.state) {
    current = await repos.threads.setState(ownerId, next.id, next.state);
  }
  if (next.state === "archived") current = await repos.threads.archive(ownerId, next.id);
  return current;
}

async function applyUpdate(deps: ThreadDeps, ownerId: string, next: Thread): Promise<Thread> {
  const found = await deps.repos.threads.findById(ownerId, next.id);
  if (found === null) throw notFound("thread");
  if (found.state === "archived") throw new DomainError("conflict", "thread is archived");
  return seen(deps, await applyFields(deps, ownerId, found, next), ownerId);
}

export function createThreadRepository(deps: ThreadDeps): ThreadRepository {
  return {
    create: async ({ ownerId, goal, lang }) => {
      const created = await deps.repos.threads.create(ownerId, {
        title: truncate(goal, THREAD_TITLE_MAX),
        mode: DEFAULT_THREAD_MODE,
        contractId: null,
        experimentArm: null,
      });
      const row =
        lang === null ? created : await deps.repos.threads.setLang(ownerId, created.id, lang);
      deps.profiles.remember(row.id, {
        goal,
        lang: row.lang ?? DEFAULT_LANG,
        mode: row.mode,
        modeSource: row.modeSource,
      });
      return seen(deps, row, ownerId);
    },
    findById: async (ownerId, threadId) => {
      const row = await deps.repos.threads.findById(ownerId, threadId);
      return row === null ? undefined : seen(deps, row, ownerId);
    },
    listByOwner: async (ownerId, options) => {
      const rows = await deps.repos.threads.listByLearner(ownerId, { state: options?.state });
      return rows.map((row) => seen(deps, row, ownerId));
    },
    search: async (ownerId, input) => {
      const rows = await deps.repos.threads.search(ownerId, input);
      return rows.map((row) => seen(deps, row, ownerId));
    },
    rename: async (ownerId, threadId, title) =>
      seen(deps, await deps.repos.threads.rename(ownerId, threadId, title), ownerId),
    archive: async (ownerId, threadId) =>
      seen(deps, await deps.repos.threads.archive(ownerId, threadId), ownerId),
    unarchive: async (ownerId, threadId) =>
      seen(deps, await deps.repos.threads.unarchive(ownerId, threadId), ownerId),
    update: (ownerId, thread) => applyUpdate(deps, ownerId, thread),
  };
}
