import type { EnqueueOptions, Job, JobQueue } from "../ports/jobs.js";

/** One call to `enqueue`, exactly as the service made it. */
export interface EnqueueCall {
  readonly kind: string;
  readonly ownerId: string;
  readonly payload: unknown;
  readonly options: EnqueueOptions | undefined;
}

export interface FakeJobQueue extends JobQueue {
  /** Every enqueue, in order. Nothing runs the jobs: tests drive the handler themselves. */
  readonly enqueued: readonly EnqueueCall[];
}

/** In-memory JobQueue for tests. Owner-scoped like the real queue; it does not dedupe or run anything. */
export function createFakeJobQueue(): FakeJobQueue {
  const enqueued: EnqueueCall[] = [];
  const jobs = new Map<string, Job>();
  let sequence = 0;
  return {
    enqueued,
    enqueue: <P>(
      kind: string,
      ownerId: string,
      payload: P,
      options?: EnqueueOptions,
    ): Promise<Job<P>> => {
      enqueued.push({ kind, ownerId, payload, options });
      sequence += 1;
      const job: Job<P> = {
        id: `job-${String(sequence)}`,
        kind,
        ownerId,
        payload,
        attempt: 0,
        status: "queued",
        progress: null,
        resultRef: null,
      };
      jobs.set(job.id, job);
      return Promise.resolve(job);
    },
    get: (ownerId, jobId) => Promise.resolve(ownedJob(jobs, ownerId, jobId) ?? null),
    cancel: (ownerId, jobId) => {
      const job = ownedJob(jobs, ownerId, jobId);
      if (job === undefined || (job.status !== "queued" && job.status !== "running"))
        return Promise.resolve(false);
      jobs.set(jobId, { ...job, status: "cancelled" });
      return Promise.resolve(true);
    },
  };
}

function ownedJob(jobs: ReadonlyMap<string, Job>, ownerId: string, jobId: string): Job | undefined {
  const job = jobs.get(jobId);
  return job?.ownerId === ownerId ? job : undefined;
}
