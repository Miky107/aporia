import { registerRetentionPurge } from "../application/lifecycle/retention-purge.js";
import type { BlobStore } from "../ports/blob-store.js";
import type { ExportRepository } from "../ports/export-repository.js";
import type { JobQueue, JobWorker } from "../ports/jobs.js";
import type { Logger } from "../ports/observability.js";
import type { RetentionStore } from "../ports/retention.js";
import type { Clock } from "../ports/runtime.js";

export interface RetentionWiring {
  /** Present only when the storage has a retention store (db persistence). */
  readonly store: RetentionStore | undefined;
  readonly exports: ExportRepository;
  readonly blobs: BlobStore;
  readonly jobs: JobQueue;
  readonly worker: JobWorker;
  readonly clock: Clock;
  readonly logger: Logger;
}

/**
 * Registers the scheduled purge on the shared worker. Memory persistence has no retention store, so nothing is
 * registered in that mode and the purge never runs there.
 */
export function registerRetention(wiring: RetentionWiring): void {
  if (wiring.store === undefined) return;
  registerRetentionPurge(wiring.worker, {
    store: wiring.store,
    exports: wiring.exports,
    blobs: wiring.blobs,
    jobs: wiring.jobs,
    clock: wiring.clock,
    logger: wiring.logger,
  });
}
