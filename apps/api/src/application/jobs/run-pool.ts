import type { JobHandler } from "../../ports/jobs.js";
import type { StoredJob } from "../../ports/job-store.js";
import type { Logger } from "../../ports/observability.js";
import { describeError, runJob, type AbortReason, type RunEnv } from "./run-job.js";

export interface PoolOptions {
  /** Jobs running at once in this process. */
  readonly concurrency: number;
  /** Per-kind caps; kinds not listed are limited only by `concurrency`. */
  readonly kindConcurrency?: Readonly<Record<string, number>>;
}

export interface ActiveRun {
  readonly job: StoredJob;
  readonly control: AbortController;
  readonly done: Promise<void>;
}

/** Running jobs, capped in total and per kind. A run that settles frees its slot and calls `onSettled`. */
export interface RunPool {
  /** Slots left across all kinds. */
  free(): number;
  /** Whether one more job of this kind may start now. */
  hasCapacity(kind: string): boolean;
  launch(job: StoredJob, handler: JobHandler): void;
  active(): readonly ActiveRun[];
  abortAll(reason: AbortReason): void;
  /** Waits up to `ms` for every run to finish. Resolves false when some are still running. */
  drain(ms: number): Promise<boolean>;
}

/** Resolves true when `work` settles within `ms`, false on timeout. The timer is cleared either way. */
async function within(work: Promise<unknown>, ms: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => {
      resolve(false);
    }, ms);
  });
  try {
    return await Promise.race([work.then(() => true), timedOut]);
  } finally {
    clearTimeout(timer);
  }
}

export function createRunPool(
  options: PoolOptions,
  env: RunEnv,
  onSettled: () => void,
  logger: Logger,
): RunPool {
  const runs = new Map<string, ActiveRun>();
  const kindCounts = new Map<string, number>();
  const capFor = (kind: string): number =>
    Math.min(options.concurrency, options.kindConcurrency?.[kind] ?? options.concurrency);
  const bump = (kind: string, delta: number): void => {
    kindCounts.set(kind, (kindCounts.get(kind) ?? 0) + delta);
  };

  return {
    free: () => options.concurrency - runs.size,
    hasCapacity: (kind) =>
      runs.size < options.concurrency && (kindCounts.get(kind) ?? 0) < capFor(kind),
    launch: (job, handler) => {
      const control = new AbortController();
      const done = runJob(job, handler, env, control)
        .catch((error: unknown) => {
          logger.error({ jobId: job.id, err: describeError(error) }, "jobs.run_crashed");
        })
        .finally(() => {
          runs.delete(job.id);
          bump(job.kind, -1);
          onSettled();
        });
      runs.set(job.id, { job, control, done });
      bump(job.kind, 1);
    },
    active: () => [...runs.values()],
    abortAll: (reason) => {
      for (const run of runs.values()) run.control.abort(reason);
    },
    drain: (ms) => within(Promise.all([...runs.values()].map((run) => run.done)), ms),
  };
}
