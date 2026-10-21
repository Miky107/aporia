import type { JobContext, JobHandler } from "../../ports/jobs.js";
import type { JobStore, LeaseRef, Settlement, StoredJob } from "../../ports/job-store.js";
import type { Logger } from "../../ports/observability.js";
import type { Clock } from "../../ports/runtime.js";
import { retryDelayMs } from "./backoff.js";
import { toJob } from "./queue.js";

/** Why a run was interrupted. The first reason wins; later aborts are ignored by the signal. */
export type AbortReason = "cancelled" | "lease-lost" | "timeout" | "shutdown";

const ERROR_MAX_CHARS = 500;

export interface RunEnv {
  readonly store: JobStore;
  readonly clock: Clock;
  readonly random: () => number;
  readonly logger: Logger;
  readonly workerId: string;
  readonly leaseMs: number;
  readonly handlerTimeoutMs: number;
}

/** Bounded text for an error, so one huge message cannot bloat the row. */
export function describeError(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.slice(0, ERROR_MAX_CHARS);
}

/**
 * Settles with the work, or rejects as soon as the signal aborts. A handler that ignores its signal therefore cannot
 * hold the lease past a timeout; its late result is dropped.
 */
export function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => {
      reject(new Error(`run interrupted: ${String(signal.reason)}`));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    void work.then(resolve, reject).finally(() => {
      signal.removeEventListener("abort", onAbort);
    });
  });
}

/** Progress is a fraction from 0 to 1; anything else is ignored rather than stored. */
export function clampFraction(fraction: number): number | null {
  if (!Number.isFinite(fraction)) return null;
  return Math.min(1, Math.max(0, fraction));
}

function failureSettlement(job: StoredJob, error: string, env: RunEnv): Settlement {
  if (job.attempt >= job.maxAttempts) return { kind: "failed", error };
  const delay = retryDelayMs(job.attempt, env.random);
  return { kind: "retry", runAt: new Date(env.clock.now().getTime() + delay), error };
}

/**
 * What the run does to its lease. `undefined` means the lease was lost, so nothing may be written: another worker
 * owns the job now. An interruption by the owner ends the job; by shutdown it goes back to the queue unattempted.
 */
function settlementFor(
  job: StoredJob,
  control: AbortController,
  outcome: { readonly failure: string | undefined; readonly resultRef: string | null },
  env: RunEnv,
): Settlement | undefined {
  const reason: unknown = control.signal.aborted ? control.signal.reason : undefined;
  if (reason === "lease-lost") return undefined;
  if (reason === "cancelled") return { kind: "cancelled" };
  if (reason === "shutdown") return { kind: "released" };
  const failure = reason === "timeout" ? "handler timed out" : outcome.failure;
  if (failure !== undefined) return failureSettlement(job, failure, env);
  return { kind: "succeeded", resultRef: outcome.resultRef };
}

async function heartbeatOnce(
  lease: LeaseRef,
  progress: number | null,
  env: RunEnv,
  control: AbortController,
): Promise<void> {
  try {
    const state = await env.store.heartbeat(lease, env.clock.now(), env.leaseMs, progress);
    if (state === "cancel-requested") control.abort("cancelled");
    if (state === "lost") control.abort("lease-lost");
  } catch (error) {
    // A failed heartbeat is not fatal: the lease keeps its last expiry and the job is reclaimed if it lapses.
    env.logger.warn({ jobId: lease.id, err: describeError(error) }, "jobs.heartbeat_failed");
  }
}

async function settleRun(lease: LeaseRef, settlement: Settlement, env: RunEnv): Promise<void> {
  try {
    const applied = await env.store.settle(lease, env.clock.now(), settlement);
    if (!applied) env.logger.warn({ jobId: lease.id }, "jobs.settle_fenced");
  } catch (error) {
    // The lease expires and the job runs again; handlers are idempotent by contract.
    env.logger.error({ jobId: lease.id, err: describeError(error) }, "jobs.settle_failed");
  }
}

/**
 * Runs one leased job: the handler, a heartbeat every third of the lease (which also carries progress and reveals
 * cancellation or lease loss), a handler timeout, and the settlement. Never throws; failures are recorded on the job.
 */
export async function runJob(
  job: StoredJob,
  handler: JobHandler,
  env: RunEnv,
  control: AbortController,
): Promise<void> {
  const lease: LeaseRef = { id: job.id, ownerId: job.ownerId, workerId: env.workerId };
  const beat = (progress: number | null): Promise<void> =>
    heartbeatOnce(lease, progress, env, control);
  const ctx: JobContext = {
    signal: control.signal,
    progress: async (fraction: number) => {
      const value = clampFraction(fraction);
      if (value !== null) await beat(value);
    },
  };
  const heartbeat = setInterval(() => void beat(null), Math.max(1, Math.floor(env.leaseMs / 3)));
  const timeout = setTimeout(() => {
    control.abort("timeout");
  }, env.handlerTimeoutMs);
  let failure: string | undefined;
  let resultRef: string | null = null;
  try {
    resultRef = await untilAborted(handler(toJob(job), ctx), control.signal);
  } catch (error) {
    failure = describeError(error);
  } finally {
    clearInterval(heartbeat);
    clearTimeout(timeout);
  }
  const settlement = settlementFor(job, control, { failure, resultRef }, env);
  if (settlement === undefined) {
    env.logger.warn({ jobId: job.id, kind: job.kind }, "jobs.lease_lost");
    return;
  }
  await settleRun(lease, settlement, env);
}
