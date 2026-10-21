import type { Job, JobHandler, JobWorker } from "../../ports/jobs.js";
import type { JobStore, StoredJob } from "../../ports/job-store.js";
import type { Logger } from "../../ports/observability.js";
import type { Clock } from "../../ports/runtime.js";
import { describeError, type RunEnv } from "./run-job.js";
import { createRunPool, type RunPool } from "./run-pool.js";
import { createWaker, type Waker } from "./waker.js";

export interface WorkerOptions {
  readonly workerId: string;
  readonly leaseMs: number;
  /** Idle wait between claims when no notification arrives. */
  readonly pollMs: number;
  /** Jobs running at once in this process. */
  readonly concurrency: number;
  /** Per-kind caps; kinds not listed are limited only by `concurrency`. */
  readonly kindConcurrency?: Readonly<Record<string, number>>;
  readonly handlerTimeoutMs: number;
  /** How long stop() waits for running handlers before it releases their leases. */
  readonly drainMs: number;
}

export interface WorkerDeps {
  readonly store: JobStore;
  readonly clock: Clock;
  readonly random: () => number;
  readonly logger: Logger;
}

type Unsubscribe = () => Promise<void>;

/** What claiming and releasing need from the worker. */
interface ClaimEnv {
  readonly store: JobStore;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly workerId: string;
  readonly leaseMs: number;
  readonly handlers: ReadonlyMap<string, JobHandler>;
  readonly pool: RunPool;
}

function validateOptions(options: WorkerOptions): void {
  if (!Number.isInteger(options.concurrency) || options.concurrency < 1) {
    throw new RangeError("concurrency must be a positive integer");
  }
  const durations = {
    leaseMs: options.leaseMs,
    pollMs: options.pollMs,
    handlerTimeoutMs: options.handlerTimeoutMs,
  };
  for (const [name, value] of Object.entries({ ...durations, drainMs: options.drainMs })) {
    if (!(value > 0)) throw new RangeError(`${name} must be positive`);
  }
}

function runEnvFor(options: WorkerOptions, deps: WorkerDeps): RunEnv {
  return {
    store: deps.store,
    clock: deps.clock,
    random: deps.random,
    logger: deps.logger,
    workerId: options.workerId,
    leaseMs: options.leaseMs,
    handlerTimeoutMs: options.handlerTimeoutMs,
  };
}

/** Gives a leased job back without counting the attempt. A failure leaves the lease to expire, which also reclaims it. */
async function releaseLease(env: ClaimEnv, job: StoredJob): Promise<void> {
  try {
    await env.store.settle(
      { id: job.id, ownerId: job.ownerId, workerId: env.workerId },
      env.clock.now(),
      {
        kind: "released",
      },
    );
  } catch (error) {
    env.logger.error({ jobId: job.id, err: describeError(error) }, "jobs.release_failed");
  }
}

/** Claims into the free slots. A kind that filled up while the batch was in flight is released again. */
async function claimBatch(env: ClaimEnv): Promise<number> {
  const free = env.pool.free();
  const kinds = [...env.handlers.keys()].filter((kind) => env.pool.hasCapacity(kind));
  if (free <= 0 || kinds.length === 0) return 0;
  let claimed: readonly StoredJob[];
  try {
    claimed = await env.store.claim({
      kinds,
      workerId: env.workerId,
      now: env.clock.now(),
      leaseMs: env.leaseMs,
      limit: free,
    });
  } catch (error) {
    env.logger.error({ err: describeError(error) }, "jobs.claim_failed");
    return 0;
  }
  const overflow: StoredJob[] = [];
  for (const job of claimed) {
    const handler = env.handlers.get(job.kind);
    if (handler !== undefined && env.pool.hasCapacity(job.kind)) env.pool.launch(job, handler);
    else overflow.push(job);
  }
  await Promise.all(overflow.map((job) => releaseLease(env, job)));
  return claimed.length;
}

/** Subscribes `onWake` to store notifications. A store without them, or a failed subscribe, falls back to polling. */
async function subscribeWaker(
  store: JobStore,
  onWake: () => void,
  logger: Logger,
): Promise<Unsubscribe | undefined> {
  if (store.subscribe === undefined) return undefined;
  try {
    return await store.subscribe(onWake);
  } catch (error) {
    logger.warn({ err: describeError(error) }, "jobs.subscribe_failed_polling_only");
    return undefined;
  }
}

/**
 * Claim loop with bounded concurrency (in total and per kind), leases kept alive by runJob, and a graceful stop. Only
 * kinds with a registered handler are claimed, so an unknown kind never fails for lack of a handler. Idle waits end
 * early on a notification from the store or when a run finishes.
 */
export function createJobWorker(options: WorkerOptions, deps: WorkerDeps): JobWorker {
  validateOptions(options);
  const { store, clock, logger } = deps;
  const handlers = new Map<string, JobHandler>();
  const waker: Waker = createWaker(options.pollMs);
  const pool = createRunPool(options, runEnvFor(options, deps), waker.nudge, logger);
  const env: ClaimEnv = {
    store,
    clock,
    logger,
    workerId: options.workerId,
    leaseMs: options.leaseMs,
    handlers,
    pool,
  };
  let started = false;
  let stopping: Promise<void> | undefined;
  const stopped = (): boolean => stopping !== undefined;
  let loopDone: Promise<void> = Promise.resolve();
  let subscribed: Promise<Unsubscribe | undefined> = Promise.resolve(undefined);

  async function loop(): Promise<void> {
    while (!stopped()) {
      const claimed = await claimBatch(env);
      if (claimed === 0 && !stopped()) await waker.wait();
    }
  }

  async function shutdown(): Promise<void> {
    waker.nudge();
    const unsubscribe = await subscribed;
    try {
      await unsubscribe?.();
    } catch (error) {
      logger.warn({ err: describeError(error) }, "jobs.unsubscribe_failed");
    }
    await loopDone;
    pool.abortAll("shutdown");
    if (await pool.drain(options.drainMs)) return;
    logger.warn({ count: pool.active().length }, "jobs.drain_timeout");
    await Promise.all(pool.active().map((run) => releaseLease(env, run.job)));
  }

  return {
    register<P>(kind: string, handler: JobHandler<P>): void {
      if (handlers.has(kind)) throw new Error(`job kind ${kind} already has a handler`);
      handlers.set(kind, (job, ctx) => handler(job as Job<P>, ctx));
    },

    start(): void {
      if (started || stopped()) return;
      started = true;
      subscribed = subscribeWaker(store, waker.nudge, logger);
      loopDone = loop().catch((error: unknown) => {
        logger.error({ err: describeError(error) }, "jobs.loop_crashed");
      });
    },

    stop(): Promise<void> {
      stopping ??= shutdown();
      return stopping;
    },
  };
}
