import type { Moment } from "../../domain/moment/moment.js";
import type { MomentRepository } from "../../ports/repositories.js";

export function createMemoryMomentRepository(): MomentRepository {
  const moments = new Map<string, Moment>();
  return {
    save: (moment) => {
      moments.set(moment.id, moment);
      return Promise.resolve();
    },
    findById: (id) => Promise.resolve(moments.get(id)),
    listByThread: (threadId) =>
      Promise.resolve([...moments.values()].filter((moment) => moment.threadId === threadId)),
  };
}
