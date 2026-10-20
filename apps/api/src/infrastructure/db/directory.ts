export interface ThreadEntry {
  readonly ownerId: string;
  readonly contractId: string | null;
}

/**
 * In-process index that lets ports without a learner id (event log, graph reader, moment store) find the owner
 * of a session, thread or moment. Filled whenever the repositories create or read those rows.
 */
export interface Directory {
  rememberThread(threadId: string, entry: ThreadEntry): void;
  rememberSession(sessionId: string, ownerId: string): void;
  rememberMoment(momentId: string, ownerId: string): void;
  /** Throws when the thread was never created or read through this process. */
  thread(threadId: string): ThreadEntry;
  /** Throws when the session was never created or read through this process. */
  sessionOwner(sessionId: string): string;
  findMomentOwner(momentId: string): string | undefined;
}

function lookup<T>(map: ReadonlyMap<string, T>, kind: string, id: string): T {
  const found = map.get(id);
  if (found === undefined) {
    throw new Error(`Unknown ${kind} "${id}": it was not created or read through this process, so its owner is unknown`);
  }
  return found;
}

export function createDirectory(): Directory {
  const threads = new Map<string, ThreadEntry>();
  const sessions = new Map<string, string>();
  const moments = new Map<string, string>();
  return {
    rememberThread: (threadId, entry) => {
      threads.set(threadId, entry);
    },
    rememberSession: (sessionId, ownerId) => {
      sessions.set(sessionId, ownerId);
    },
    rememberMoment: (momentId, ownerId) => {
      moments.set(momentId, ownerId);
    },
    thread: (threadId) => lookup(threads, "thread", threadId),
    sessionOwner: (sessionId) => lookup(sessions, "session", sessionId),
    findMomentOwner: (momentId) => moments.get(momentId),
  };
}
