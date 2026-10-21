import type { AporiaDriverDb } from "@aporia/db";
import { createProgressionQuery } from "@aporia/graph";
import { EMPTY_EXCERPT, type GraphReader } from "@aporia/tutor";
import type { Clock } from "../../ports/runtime.js";
import type { Directory } from "./directory.js";
import { createDrizzleGraphReader } from "./drizzle-graph-reader.js";
import { withLearnerScope } from "./learner-scope.js";

interface GraphReaderDeps {
  readonly db: AporiaDriverDb;
  readonly directory: Directory;
  readonly clock: Clock;
}

/** The planner excerpt of a thread: bounded indexed reads inside one RLS-scoped transaction. */
export function createGraphReader({ db, directory, clock }: GraphReaderDeps): GraphReader {
  return {
    excerpt: async (threadId) => {
      const { ownerId, contractId } = directory.thread(threadId);
      if (contractId === null) return EMPTY_EXCERPT;
      return withLearnerScope(db, ownerId, (tx) =>
        createProgressionQuery(createDrizzleGraphReader(tx)).excerpt({
          learnerId: ownerId,
          threadId,
          contractId,
          now: clock.now(),
        }),
      );
    },
  };
}
