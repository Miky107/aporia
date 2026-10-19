import { notFound } from "../domain/errors.js";
import { createThread, filterByState, sortByRecentActivity, type Thread, type ThreadState } from "../domain/thread/thread.js";
import type { Ports } from "../ports/runtime.js";

/** Used when the request omits `lang`. Profiles do not exist yet (phase 0). */
export const DEFAULT_LANG = "es";

export interface CreateThreadInput {
  readonly ownerId: string;
  readonly goal: string;
  readonly lang: string | undefined;
}

export interface ThreadService {
  create(input: CreateThreadInput): Promise<Thread>;
  list(ownerId: string, state: ThreadState | undefined): Promise<readonly Thread[]>;
  require(ownerId: string, threadId: string): Promise<Thread>;
}

export function createThreadService(ports: Pick<Ports, "threads" | "ids" | "clock">): ThreadService {
  return {
    create: async ({ ownerId, goal, lang }) => {
      const thread = createThread({
        id: ports.ids.next(),
        ownerId,
        goal,
        lang: lang ?? DEFAULT_LANG,
        now: ports.clock.now(),
      });
      await ports.threads.save(thread);
      return thread;
    },
    list: async (ownerId, state) => {
      const owned = sortByRecentActivity(await ports.threads.listByOwner(ownerId));
      return filterByState(owned, state);
    },
    require: async (ownerId, threadId) => {
      const thread = await ports.threads.findById(threadId);
      if (thread === undefined || thread.ownerId !== ownerId) throw notFound("thread");
      return thread;
    },
  };
}
