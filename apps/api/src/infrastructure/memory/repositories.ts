import type { Moment } from "@aporia/core/generated";
import type { MomentStore } from "@aporia/tutor";
import { DomainError, notFound } from "../../domain/errors.js";
import { createSession, endSession } from "../../domain/session/session.js";
import {
  createThread,
  DEFAULT_LANG,
  renamed,
  withLastMoment,
  type Thread,
} from "../../domain/thread/thread.js";
import type {
  MomentPinReader,
  MomentReader,
  SessionRepository,
  ThreadRepository,
} from "../../ports/repositories.js";
import type { Clock, IdGenerator } from "../../ports/runtime.js";
import type { ThreadProfiles } from "../shared/thread-profiles.js";
import { matchesState, searchOwnedThreads } from "./thread-search.js";
import { appendTo, attempt, toMomentRef, type MemoryTables } from "./tables.js";

interface RepoDeps {
  readonly tables: MemoryTables;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

function replaceThread(tables: MemoryTables, next: Thread): void {
  tables.threads.set(next.id, next);
  const owned = tables.threadsByOwner.get(next.ownerId) ?? [];
  tables.threadsByOwner.set(
    next.ownerId,
    owned.map((thread) => (thread.id === next.id ? next : thread)),
  );
}

function unarchived(tables: MemoryTables, current: Thread, now: Date): Thread {
  const next: Thread = { ...current, state: "active", updatedAt: now };
  replaceThread(tables, next);
  return next;
}

function ownedThread(tables: MemoryTables, ownerId: string, threadId: string): Thread | undefined {
  const thread = tables.threads.get(threadId);
  return thread?.ownerId === ownerId ? thread : undefined;
}

function requireOwnedThread(tables: MemoryTables, ownerId: string, threadId: string): Thread {
  const thread = ownedThread(tables, ownerId, threadId);
  if (thread === undefined) throw notFound("thread");
  return thread;
}

function createThreadRow(
  deps: RepoDeps,
  profiles: ThreadProfiles,
  input: { readonly ownerId: string; readonly goal: string; readonly lang: string | null },
): Promise<Thread> {
  const { tables } = deps;
  const { ownerId, goal, lang } = input;
  const thread = createThread({
    id: deps.ids.next(),
    ownerId,
    goal,
    lang,
    now: deps.clock.now(),
  });
  tables.threads.set(thread.id, thread);
  appendTo(tables.threadsByOwner, ownerId, thread);
  profiles.remember(thread.id, {
    goal: thread.goal,
    lang: lang ?? DEFAULT_LANG,
    mode: thread.mode,
    modeSource: thread.modeSource,
  });
  return Promise.resolve(thread);
}

function updateThreadRow(
  tables: MemoryTables,
  profiles: ThreadProfiles,
  ownerId: string,
  thread: Thread,
): Thread {
  const current = requireOwnedThread(tables, ownerId, thread.id);
  const next: Thread = {
    ...current,
    title: thread.title,
    lang: thread.lang,
    state: thread.state,
    updatedAt: thread.updatedAt,
  };
  replaceThread(tables, next);
  const profile = profiles.find(next.id);
  profiles.remember(next.id, {
    goal: next.goal,
    lang: next.lang ?? DEFAULT_LANG,
    mode: profile?.mode ?? next.mode,
    modeSource: profile?.modeSource ?? next.modeSource,
  });
  return next;
}

/** The stance lives in the tutor's profile (it moves on turns, not on thread writes); every read shows the live one. */
function withLiveStance(repo: ThreadRepository, profiles: ThreadProfiles): ThreadRepository {
  const live = (thread: Thread): Thread => {
    const profile = profiles.find(thread.id);
    return profile === undefined
      ? thread
      : { ...thread, mode: profile.mode, modeSource: profile.modeSource };
  };
  const one = async (found: Promise<Thread>): Promise<Thread> => live(await found);
  const many = async (found: Promise<readonly Thread[]>): Promise<readonly Thread[]> =>
    (await found).map(live);
  return {
    create: (input) => one(repo.create(input)),
    findById: async (ownerId, threadId) => {
      const thread = await repo.findById(ownerId, threadId);
      return thread === undefined ? undefined : live(thread);
    },
    listByOwner: (ownerId, options) => many(repo.listByOwner(ownerId, options)),
    search: (ownerId, input) => many(repo.search(ownerId, input)),
    update: (ownerId, thread) => one(repo.update(ownerId, thread)),
    rename: (ownerId, threadId, title) => one(repo.rename(ownerId, threadId, title)),
    archive: (ownerId, threadId) => one(repo.archive(ownerId, threadId)),
    unarchive: (ownerId, threadId) => one(repo.unarchive(ownerId, threadId)),
  };
}

export function createThreadRepository(deps: RepoDeps, profiles: ThreadProfiles): ThreadRepository {
  return withLiveStance(createTableThreads(deps, profiles), profiles);
}

function createTableThreads(deps: RepoDeps, profiles: ThreadProfiles): ThreadRepository {
  const { tables } = deps;
  return {
    create: (input) => createThreadRow(deps, profiles, input),
    findById: (ownerId, threadId) => Promise.resolve(ownedThread(tables, ownerId, threadId)),
    // Archived threads are hidden from listings unless a state is asked for; the db adapter filters the same way.
    listByOwner: (ownerId, options) =>
      Promise.resolve(
        (tables.threadsByOwner.get(ownerId) ?? []).filter((thread) =>
          matchesState(thread, options?.state),
        ),
      ),
    search: (ownerId, input) => Promise.resolve(searchOwnedThreads(tables, ownerId, input)),
    rename: (ownerId, threadId, title) =>
      attempt(() => {
        const thread = requireOwnedThread(tables, ownerId, threadId);
        if (thread.state === "archived") throw new DomainError("conflict", "thread is archived");
        const next = renamed(thread, title, deps.clock.now());
        replaceThread(tables, next);
        return next;
      }),
    update: (ownerId, thread) => attempt(() => updateThreadRow(tables, profiles, ownerId, thread)),
    archive: (ownerId, threadId) =>
      attempt(() => {
        const next: Thread = {
          ...requireOwnedThread(tables, ownerId, threadId),
          state: "archived",
          updatedAt: deps.clock.now(),
        };
        replaceThread(tables, next);
        return next;
      }),
    unarchive: (ownerId, threadId) =>
      attempt(() => {
        const current = requireOwnedThread(tables, ownerId, threadId);
        if (current.state !== "archived") return current;
        return unarchived(tables, current, deps.clock.now());
      }),
  };
}

export function createSessionRepository(deps: RepoDeps): SessionRepository {
  const { tables } = deps;
  const requireOwned = (ownerId: string, sessionId: string) => {
    const session = tables.sessions.get(sessionId);
    if (session?.ownerId !== ownerId) throw notFound("session");
    return session;
  };
  return {
    start: (ownerId, threadId) => {
      const session = createSession({
        id: deps.ids.next(),
        threadId,
        ownerId,
        now: deps.clock.now(),
      });
      tables.sessions.set(session.id, session);
      return Promise.resolve(session);
    },
    findById: (ownerId, sessionId) => {
      const session = tables.sessions.get(sessionId);
      return Promise.resolve(session?.ownerId === ownerId ? session : undefined);
    },
    listByThread: (ownerId, threadId) =>
      Promise.resolve(
        [...tables.sessions.values()].filter(
          (s) => s.ownerId === ownerId && s.threadId === threadId,
        ),
      ),
    end: (ownerId, sessionId) =>
      attempt(() => {
        const session = requireOwned(ownerId, sessionId);
        if (session.endedAt !== null)
          throw new DomainError("conflict", "session has already ended");
        const ended = endSession(session, deps.clock.now());
        tables.sessions.set(ended.id, ended);
        return ended;
      }),
  };
}

/** The tutor's `MomentStore`: puts keep the figure counter and the thread's `lastMomentId` current in O(1). */
export function createTutorMomentStore(deps: RepoDeps): MomentStore {
  const { tables } = deps;
  return {
    get: (id) => Promise.resolve(tables.moments.get(id)),
    put: (moment: Moment) => {
      if (tables.moments.has(moment.id)) return Promise.resolve();
      tables.moments.set(moment.id, moment);
      appendTo(tables.momentsByThread, moment.threadId, moment);
      tables.figCounters.set(
        moment.threadId,
        Math.max(tables.figCounters.get(moment.threadId) ?? 0, moment.figNumber ?? 0),
      );
      const thread = tables.threads.get(moment.threadId);
      if (thread !== undefined)
        replaceThread(tables, withLastMoment(thread, moment.id, deps.clock.now()));
      return Promise.resolve();
    },
    nextFigNumber: (threadId) => Promise.resolve((tables.figCounters.get(threadId) ?? 0) + 1),
  };
}

export function createMomentReader(tables: MemoryTables): MomentReader {
  const nameOf = (moment: Moment): string | null =>
    tables.pins.get(moment.threadId)?.get(moment.id)?.name ?? null;
  const ownedBy = (ownerId: string, moment: Moment): boolean =>
    tables.threads.get(moment.threadId)?.ownerId === ownerId;
  return {
    findById: (ownerId, momentId) => {
      const moment = tables.moments.get(momentId);
      return Promise.resolve(
        moment !== undefined && ownedBy(ownerId, moment)
          ? toMomentRef(moment, nameOf(moment))
          : undefined,
      );
    },
    listByThread: (ownerId, threadId) => {
      if (tables.threads.get(threadId)?.ownerId !== ownerId) return Promise.resolve([]);
      return Promise.resolve(
        (tables.momentsByThread.get(threadId) ?? []).map((moment) =>
          toMomentRef(moment, nameOf(moment)),
        ),
      );
    },
  };
}

export function createMomentPinReader(tables: MemoryTables): MomentPinReader {
  return {
    listByThread: (ownerId, threadId) =>
      Promise.resolve(
        tables.threads.get(threadId)?.ownerId === ownerId
          ? [...(tables.pins.get(threadId)?.values() ?? [])]
          : [],
      ),
  };
}
