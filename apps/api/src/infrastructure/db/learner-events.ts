import type { Repositories } from "@aporia/db";
import type { LearnerEvent, LearnerEventLog } from "../../ports/learner-events.js";

/** The learner's events in id order, read from the event log. The db caps one read at 200. */
export function createDbLearnerEventLog(repos: Pick<Repositories, "events">): LearnerEventLog {
  return {
    listAfter: async (ownerId, afterId, limit) => {
      const rows = await repos.events.listAfter(ownerId, afterId, limit);
      return rows.map((row): LearnerEvent => ({
        id: row.id,
        sessionId: row.sessionId,
        threadId: row.threadId,
        createdAt: row.ts,
        type: row.type,
        payload: row.payload,
      }));
    },
  };
}
