import type { Thread } from "../../domain/thread/thread.js";
import type { ThreadRepository } from "../../ports/repositories.js";

export function createMemoryThreadRepository(): ThreadRepository {
  const threads = new Map<string, Thread>();
  return {
    save: (thread) => {
      threads.set(thread.id, thread);
      return Promise.resolve();
    },
    findById: (id) => Promise.resolve(threads.get(id)),
    listByOwner: (ownerId) =>
      Promise.resolve([...threads.values()].filter((thread) => thread.ownerId === ownerId)),
  };
}
