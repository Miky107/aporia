import type { Moment } from "@aporia/core/generated";
import type { MomentStore } from "@aporia/tutor";
import { createSession } from "../../domain/session/session.js";
import { createThread, withLastMoment } from "../../domain/thread/thread.js";
import type { MomentPinReader, MomentReader, SessionRepository, ThreadRepository } from "../../ports/repositories.js";
import type { Clock, IdGenerator } from "../../ports/runtime.js";
import type { ThreadProfiles } from "../shared/thread-profiles.js";
import { appendTo, toMomentRef, type MemoryTables } from "./tables.js";

interface RepoDeps {
  readonly tables: MemoryTables;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

function replaceThread(tables: MemoryTables, next: ReturnType<typeof createThread>): void {
  tables.threads.set(next.id, next);
  const owned = tables.threadsByOwner.get(next.ownerId) ?? [];
  tables.threadsByOwner.set(
    next.ownerId,
    owned.map((thread) => (thread.id === next.id ? next : thread)),
  );
}

export function createThreadRepository(deps: RepoDeps, profiles: ThreadProfiles): ThreadRepository {
  const { tables } = deps;
  const owned = (ownerId: string, threadId: string): ReturnType<typeof createThread> | undefined => {
    const thread = tables.threads.get(threadId);
    return thread?.ownerId === ownerId ? thread : undefined;
  };
  return {
    create: ({ ownerId, goal, lang }) => {
      const thread = createThread({ id: deps.ids.next(), ownerId, goal, lang, now: deps.clock.now() });
      tables.threads.set(thread.id, thread);
      appendTo(tables.threadsByOwner, ownerId, thread);
      profiles.remember(thread.id, { goal: thread.goal, lang, mode: thread.mode });
      return Promise.resolve(thread);
    },
    findById: (ownerId, threadId) => Promise.resolve(owned(ownerId, threadId)),
    listByOwner: (ownerId) => Promise.resolve(tables.threadsByOwner.get(ownerId) ?? []),
    archive: (ownerId, threadId) => {
      const thread = owned(ownerId, threadId);
      if (thread !== undefined) replaceThread(tables, { ...thread, state: "archived", updatedAt: deps.clock.now() });
      return Promise.resolve();
    },
  };
}

export function createSessionRepository(deps: RepoDeps): SessionRepository {
  const { tables } = deps;
  return {
    start: (ownerId, threadId) => {
      const session = createSession({ id: deps.ids.next(), threadId, ownerId, now: deps.clock.now() });
      tables.sessions.set(session.id, session);
      return Promise.resolve(session);
    },
    findById: (ownerId, sessionId) => {
      const session = tables.sessions.get(sessionId);
      return Promise.resolve(session?.ownerId === ownerId ? session : undefined);
    },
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
      tables.figCounters.set(moment.threadId, Math.max(tables.figCounters.get(moment.threadId) ?? 0, moment.figNumber ?? 0));
      const thread = tables.threads.get(moment.threadId);
      if (thread !== undefined) replaceThread(tables, withLastMoment(thread, moment.id, deps.clock.now()));
      return Promise.resolve();
    },
    nextFigNumber: (threadId) => Promise.resolve((tables.figCounters.get(threadId) ?? 0) + 1),
  };
}

export function createMomentReader(tables: MemoryTables): MomentReader {
  const nameOf = (moment: Moment): string | null => tables.pins.get(moment.threadId)?.get(moment.id)?.name ?? null;
  const ownedBy = (ownerId: string, moment: Moment): boolean => tables.threads.get(moment.threadId)?.ownerId === ownerId;
  return {
    findById: (ownerId, momentId) => {
      const moment = tables.moments.get(momentId);
      return Promise.resolve(moment !== undefined && ownedBy(ownerId, moment) ? toMomentRef(moment, nameOf(moment)) : undefined);
    },
    listByThread: (ownerId, threadId) => {
      if (tables.threads.get(threadId)?.ownerId !== ownerId) return Promise.resolve([]);
      return Promise.resolve((tables.momentsByThread.get(threadId) ?? []).map((moment) => toMomentRef(moment, nameOf(moment))));
    },
  };
}

export function createMomentPinReader(tables: MemoryTables): MomentPinReader {
  return {
    listByThread: (ownerId, threadId) =>
      Promise.resolve(tables.threads.get(threadId)?.ownerId === ownerId ? [...(tables.pins.get(threadId)?.values() ?? [])] : []),
  };
}
