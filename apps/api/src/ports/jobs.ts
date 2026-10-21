/** Background work owned by one person. Persisted so it survives restarts; handlers must be idempotent. */

/** Lifecycle of a job; `interaction.jobs.status` stores these values. */
export type JobStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled";

/** Options when enqueueing. `dedupeKey` makes enqueue idempotent per owner and kind while a job is open. */
export interface EnqueueOptions {
  readonly runAt?: Date;
  readonly dedupeKey?: string;
  readonly maxAttempts?: number;
}

/** A job as handlers and readers see it. `payload` is validated by the handler that owns `kind`. */
export interface Job<P = unknown> {
  readonly id: string;
  readonly kind: string;
  readonly ownerId: string;
  readonly payload: P;
  readonly attempt: number;
  readonly status: JobStatus;
  readonly progress: number | null;
  readonly resultRef: string | null;
}

/** What a running handler may do besides returning: report progress and observe cancellation. */
export interface JobContext {
  readonly signal: AbortSignal;
  progress(fraction: number): Promise<void>;
}

/** Runs one job kind. Throwing retries with backoff until `maxAttempts`; the returned string becomes `resultRef`. */
export type JobHandler<P = unknown> = (job: Job<P>, ctx: JobContext) => Promise<string | null>;

/** Enqueue, inspect and cancel jobs. Workers claim with `FOR UPDATE SKIP LOCKED` in the db adapter. */
export interface JobQueue {
  enqueue<P>(kind: string, ownerId: string, payload: P, options?: EnqueueOptions): Promise<Job<P>>;
  get(ownerId: string, jobId: string): Promise<Job | null>;
  cancel(ownerId: string, jobId: string): Promise<boolean>;
}

/** Registers handlers and runs the claim loop; started and stopped by the composition root. */
export interface JobWorker {
  register<P>(kind: string, handler: JobHandler<P>): void;
  start(): void;
  stop(): Promise<void>;
}
