/**
 * Persistence port of the job queue. The queue and the worker depend only on this interface; the adapters are PostgreSQL
 * (`interaction.jobs` with the `claim_jobs` function) and memory. Methods take `now` from the caller so that tests and
 * the worker share one clock. Every method is scoped to one owner except `claim`, which workers call across owners.
 */
import type { JobStatus } from "./jobs.js";

/** A job row as the application sees it. `cancelRequested` is internal; the public `Job` port does not expose it. */
export interface StoredJob {
  readonly id: string;
  readonly kind: string;
  readonly ownerId: string;
  readonly payload: unknown;
  readonly status: JobStatus;
  readonly attempt: number;
  readonly maxAttempts: number;
  readonly progress: number | null;
  readonly resultRef: string | null;
  readonly lastError: string | null;
  readonly runAt: Date;
  readonly createdAt: Date;
  readonly cancelRequested: boolean;
}

export interface NewJob {
  readonly id: string;
  readonly kind: string;
  readonly ownerId: string;
  readonly payload: unknown;
  readonly runAt: Date;
  readonly maxAttempts: number;
  readonly dedupeKey: string | null;
  readonly createdAt: Date;
}

/** Identifies one lease. Heartbeats and settlements apply only while this worker still holds the job. */
export interface LeaseRef {
  readonly id: string;
  readonly ownerId: string;
  readonly workerId: string;
}

/**
 * `cancelled`: a queued job was stopped, or it was already cancelled (repeat calls are idempotent). `cancel-requested`:
 * a running job will stop at its next checkpoint. `finished`: the job succeeded or failed. `missing`: no such job.
 */
export type CancelOutcome = "cancelled" | "cancel-requested" | "finished" | "missing";

/** `held`: keep going. `cancel-requested`: the owner asked to stop. `lost`: the lease expired and was taken over. */
export type LeaseState = "held" | "cancel-requested" | "lost";

export interface ClaimRequest {
  readonly kinds: readonly string[];
  readonly workerId: string;
  readonly now: Date;
  readonly leaseMs: number;
  readonly limit: number;
}

/**
 * How a leased job ends. `released` returns the job to the queue without counting the attempt (shutdown). `retry`
 * re-queues at `runAt`. Both `retry` and `released` end as `cancelled` when the owner asked to cancel meanwhile.
 */
export type Settlement =
  | { readonly kind: "succeeded"; readonly resultRef: string | null }
  | { readonly kind: "failed"; readonly error: string }
  | { readonly kind: "cancelled" }
  | { readonly kind: "retry"; readonly runAt: Date; readonly error: string }
  | { readonly kind: "released" };

export interface InsertResult {
  readonly job: StoredJob;
  /** False when an open job with the same dedupe key already existed and was returned instead. */
  readonly created: boolean;
}

export interface JobStore {
  /** Inserts a job, or returns the open job with the same owner, kind and dedupe key. Wakes subscribers. */
  insert(job: NewJob): Promise<InsertResult>;
  find(ownerId: string, id: string): Promise<StoredJob | null>;
  cancel(ownerId: string, id: string, now: Date): Promise<CancelOutcome>;
  /**
   * Leases up to `limit` runnable jobs of the given kinds, oldest first, and increments their attempt count. Expired
   * leases are reclaimed; expired leases that are out of attempts or were cancelled end in a terminal state instead.
   */
  claim(request: ClaimRequest): Promise<readonly StoredJob[]>;
  /** Extends the lease and optionally records progress (0 to 1). */
  heartbeat(
    lease: LeaseRef,
    now: Date,
    leaseMs: number,
    progress: number | null,
  ): Promise<LeaseState>;
  /** Returns false when the lease is no longer held, so the caller knows the settlement did not apply. */
  settle(lease: LeaseRef, now: Date, outcome: Settlement): Promise<boolean>;
  /** Wakes `onWake` when a job becomes runnable. Optional: the worker also polls. Returns the unsubscribe function. */
  subscribe?(onWake: () => void): Promise<() => Promise<void>>;
}
