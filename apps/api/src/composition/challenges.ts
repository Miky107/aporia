import type { RunContext, ModelRuntime } from "@aporia/model-runtime";
import { uuidGenerator } from "../adapters/system/ids.js";
import type { ChallengeDeps } from "../application/challenges/deps.js";
import { registerChallengeJobs } from "../application/challenges/service.js";
import { createRuntimeChallengeModel } from "../infrastructure/model/runtime-challenge-model.js";
import type { JobQueue, JobWorker } from "../ports/jobs.js";
import type { Logger } from "../ports/observability.js";
import type { Persistence } from "../ports/persistence.js";
import type { Clock } from "../ports/runtime.js";

export interface ChallengeCompositionDeps {
  readonly persistence: Persistence;
  readonly runtime: ModelRuntime;
  readonly tenancy: RunContext["tenancy"];
  readonly queue: JobQueue;
  readonly worker: JobWorker;
  readonly clock: Clock;
  readonly logger: Logger;
}

/** The challenge model on the guarded runtime, the challenge jobs on the shared worker, and the deps the service reads. */
export function composeChallenges(deps: ChallengeCompositionDeps): ChallengeDeps {
  const { persistence } = deps;
  const challengeDeps: ChallengeDeps = {
    challenges: persistence.challenges,
    reviews: persistence.reviews,
    threads: persistence.threads,
    sessions: persistence.sessions,
    moments: persistence.moments,
    concepts: persistence.concepts,
    conceptNodes: persistence.conceptNodes,
    coverage: persistence.coverage,
    store: persistence.notebook,
    learnerEvents: persistence.learnerEvents,
    events: persistence.events,
    model: createRuntimeChallengeModel({
      runtime: deps.runtime,
      tenancy: deps.tenancy,
      ids: uuidGenerator,
    }),
    jobs: deps.queue,
    ids: persistence.reviewIds,
    clock: deps.clock,
    logger: deps.logger,
  };
  registerChallengeJobs(deps.worker, challengeDeps);
  return challengeDeps;
}
