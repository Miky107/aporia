import type { EnqueueOptions, Job, JobQueue } from "../../ports/jobs.js";
import type { JobStore, StoredJob } from "../../ports/job-store.js";
import type { Clock, IdGenerator } from "../../ports/runtime.js";

export const JOB_PAYLOAD_MAX_BYTES = 64 * 1024;
export const JOB_MAX_ATTEMPTS = 20;
export const DEFAULT_MAX_ATTEMPTS = 5;
export const DEDUPE_KEY_MAX_LENGTH = 200;

const KIND_PATTERN = /^[a-z][a-z0-9_.-]{0,63}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface JobQueueDeps {
  readonly store: JobStore;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

/** The public view of a stored job. Internal fields (last error, lease, cancel request) stay in the store. */
export function toJob<P = unknown>(job: StoredJob): Job<P> {
  return {
    id: job.id,
    kind: job.kind,
    ownerId: job.ownerId,
    payload: job.payload as P,
    attempt: job.attempt,
    status: job.status,
    progress: job.progress,
    resultRef: job.resultRef,
  };
}

function validateKindAndPayload(kind: string, payload: unknown): void {
  if (!KIND_PATTERN.test(kind)) throw new RangeError(`invalid job kind: ${kind}`);
  // JSON.stringify returns undefined for values JSON cannot carry (undefined, functions, symbols); its type says string.
  const json = JSON.stringify(payload) as string | undefined;
  if (json === undefined) throw new TypeError("job payload must be JSON-serializable");
  if (new TextEncoder().encode(json).byteLength > JOB_PAYLOAD_MAX_BYTES) {
    throw new RangeError(`job payload exceeds ${String(JOB_PAYLOAD_MAX_BYTES)} bytes`);
  }
}

function validateOptions(options: EnqueueOptions): void {
  const attempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  if (!Number.isInteger(attempts) || attempts < 1 || attempts > JOB_MAX_ATTEMPTS) {
    throw new RangeError(`maxAttempts must be an integer from 1 to ${String(JOB_MAX_ATTEMPTS)}`);
  }
  const key = options.dedupeKey;
  if (key !== undefined && (key.length === 0 || key.length > DEDUPE_KEY_MAX_LENGTH)) {
    throw new RangeError(`dedupeKey must be 1 to ${String(DEDUPE_KEY_MAX_LENGTH)} characters`);
  }
}

/**
 * Enqueue, inspect and cancel jobs for one owner. Ids that are not UUIDs are reported as missing rather than sent to
 * the database. Cancel reports success for a queued job, a running job whose stop was requested, and an already
 * cancelled job, so repeated cancels are idempotent.
 */
export function createJobQueue(deps: JobQueueDeps): JobQueue {
  const { store, clock, ids } = deps;
  return {
    async enqueue<P>(
      kind: string,
      ownerId: string,
      payload: P,
      options: EnqueueOptions = {},
    ): Promise<Job<P>> {
      validateKindAndPayload(kind, payload);
      validateOptions(options);
      const now = clock.now();
      const result = await store.insert({
        id: ids.next(),
        kind,
        ownerId,
        payload,
        runAt: options.runAt ?? now,
        maxAttempts: options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,
        dedupeKey: options.dedupeKey ?? null,
        createdAt: now,
      });
      return toJob<P>(result.job);
    },

    async get(ownerId: string, jobId: string): Promise<Job | null> {
      if (!UUID_PATTERN.test(jobId)) return null;
      const job = await store.find(ownerId, jobId);
      return job === null ? null : toJob(job);
    },

    async cancel(ownerId: string, jobId: string): Promise<boolean> {
      if (!UUID_PATTERN.test(jobId)) return false;
      const outcome = await store.cancel(ownerId, jobId, clock.now());
      return outcome === "cancelled" || outcome === "cancel-requested";
    },
  };
}
