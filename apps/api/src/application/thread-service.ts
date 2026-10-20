import { notFound } from "../domain/errors.js";
import { DEFAULT_LANG, filterByState, sortByRecentActivity, type Thread, type ThreadState } from "../domain/thread/thread.js";
import type { ThreadRepository } from "../ports/repositories.js";

export interface CreateThreadInput {
  readonly ownerId: string;
  readonly goal: string;
  readonly lang: string | undefined;
}

export interface ThreadService {
  create(input: CreateThreadInput): Promise<Thread>;
  list(ownerId: string, state: ThreadState | undefined): Promise<readonly Thread[]>;
  require(ownerId: string, threadId: string): Promise<Thread>;
  archive(ownerId: string, threadId: string): Promise<void>;
}

export function createThreadService(threads: ThreadRepository): ThreadService {
  const require = async (ownerId: string, threadId: string): Promise<Thread> => {
    const thread = await threads.findById(ownerId, threadId);
    if (thread === undefined) throw notFound("thread");
    return thread;
  };
  return {
    create: ({ ownerId, goal, lang }) => threads.create({ ownerId, goal: goal.trim(), lang: lang ?? DEFAULT_LANG }),
    list: async (ownerId, state) => filterByState(sortByRecentActivity(await threads.listByOwner(ownerId)), state),
    require,
    archive: async (ownerId, threadId) => {
      await require(ownerId, threadId);
      await threads.archive(ownerId, threadId);
    },
  };
}
