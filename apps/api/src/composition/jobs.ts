import { runAsOwner } from "../application/byok/owner-scope.js";
import { createJobQueue } from "../application/jobs/queue.js";
import { createJobWorker } from "../application/jobs/worker.js";
import type { JobStore } from "../ports/job-store.js";
import type { JobHandler, JobQueue, JobWorker } from "../ports/jobs.js";
import type { Logger } from "../ports/observability.js";
import type { Clock, IdGenerator } from "../ports/runtime.js";

/**
 * Worker tuning for one process. The lease outlives several missed heartbeats (one every third of it); a handler is
 * timed out long before a crashed worker's lease would matter; the drain stays under a typical container grace period.
 */
export const JOB_WORKER_SETTINGS = {
  leaseMs: 60_000,
  pollMs: 5_000,
  concurrency: 4,
  handlerTimeoutMs: 10 * 60_000,
  drainMs: 15_000,
} as const;

export interface JobDeps {
  readonly store: JobStore;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly logger: Logger;
  readonly random?: () => number;
}

export interface Jobs {
  /** Enqueue, inspect and cancel. Handed to the services. */
  readonly queue: JobQueue;
  /** Claim loop. Handlers are registered by their owners; the composition root starts and stops it. */
  readonly worker: JobWorker;
}

/** Every handler runs in its job owner's scope, so model tasks a job starts use that learner's own keys (BYOK). */
export function ownerScoped(worker: JobWorker): JobWorker {
  return {
    register<P>(kind: string, handler: JobHandler<P>) {
      worker.register<P>(kind, (job, ctx) => runAsOwner(job.ownerId, () => handler(job, ctx)));
    },
    start: () => {
      worker.start();
    },
    stop: () => worker.stop(),
  };
}

export function composeJobs(deps: JobDeps): Jobs {
  const queue = createJobQueue({ store: deps.store, clock: deps.clock, ids: deps.ids });
  const worker = createJobWorker(
    { workerId: deps.ids.next(), ...JOB_WORKER_SETTINGS },
    {
      store: deps.store,
      clock: deps.clock,
      random: deps.random ?? (() => Math.random()),
      logger: deps.logger,
    },
  );
  return { queue, worker: ownerScoped(worker) };
}
