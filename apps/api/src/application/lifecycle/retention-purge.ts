import type { BlobStore } from "../../ports/blob-store.js";
import type { ExportRepository } from "../../ports/export-repository.js";
import type { JobQueue, JobWorker } from "../../ports/jobs.js";
import type { Logger } from "../../ports/observability.js";
import type { ExpiredExportRef, RetentionStore } from "../../ports/retention.js";
import type { Clock } from "../../ports/runtime.js";
import { expireIfDue } from "../export/export-expiry.js";
import {
  AI_INVOCATION_METADATA_TTL_MS,
  EXPORT_SWEEP_BATCH,
  EXPORT_SWEEP_MAX_PASSES,
  IDLE_RATE_LIMIT_BUCKET_MS,
  RETENTION_JOB_OWNER_ID,
} from "./retention-policy.js";

export const RETENTION_PURGE_JOB = "retention.purge";

/** `scheduledFor` is the UTC day the run is for. It names the run in the logs; the dedupe key is built from the same day. */
export interface RetentionPurgePayload {
  readonly scheduledFor: string;
}

export interface RetentionPurgeDeps {
  readonly store: RetentionStore;
  readonly exports: ExportRepository;
  readonly blobs: BlobStore;
  readonly jobs: JobQueue;
  readonly clock: Clock;
  readonly logger: Logger;
}

export interface RetentionPurgeReport {
  readonly invocationsDeleted: number;
  readonly bucketsPruned: number;
  readonly exportsExpired: number;
  /** Failed attempts to expire one export. A failed export stays ready and the next run tries it again. */
  readonly exportFailures: number;
}

/** The first instant of the UTC day after `now`. */
export function nextRetentionRunAt(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

/**
 * Queues the purge to run at `runAt`. The dedupe key is the UTC day, so the run's own reschedule and the boot-time
 * bootstrap both land on the same open job instead of adding a second chain.
 */
export async function scheduleRetentionPurge(jobs: JobQueue, runAt: Date): Promise<void> {
  const day = runAt.toISOString().slice(0, 10);
  const payload: RetentionPurgePayload = { scheduledFor: day };
  await jobs.enqueue(RETENTION_PURGE_JOB, RETENTION_JOB_OWNER_ID, payload, {
    runAt,
    dedupeKey: `${RETENTION_PURGE_JOB}:${day}`,
  });
}

/**
 * One purge run: schedules the next day's run, deletes expired AI invocation metadata, prunes idle rate-limit buckets
 * and expires due exports. Every step is idempotent, so a retried run repeats no harm.
 */
export async function runRetentionPurge(deps: RetentionPurgeDeps): Promise<RetentionPurgeReport> {
  const now = deps.clock.now();
  // Scheduled first, so a run that fails part way still leaves tomorrow's run queued.
  await scheduleRetentionPurge(deps.jobs, nextRetentionRunAt(now));
  const invocationsDeleted = await deps.store.purgeAiInvocationsBefore(
    new Date(now.getTime() - AI_INVOCATION_METADATA_TTL_MS),
  );
  const bucketsPruned = await deps.store.pruneRateLimitBuckets(
    now.getTime() - IDLE_RATE_LIMIT_BUCKET_MS,
  );
  const exports = await sweepExpiredExports(deps);
  const report: RetentionPurgeReport = {
    invocationsDeleted,
    bucketsPruned,
    exportsExpired: exports.expired,
    exportFailures: exports.failures,
  };
  deps.logger.info({ ...report }, RETENTION_PURGE_JOB);
  return report;
}

/** Registers the purge handler. The job's own payload is informational, so the handler reads nothing from it. */
export function registerRetentionPurge(worker: JobWorker, deps: RetentionPurgeDeps): void {
  worker.register<RetentionPurgePayload>(RETENTION_PURGE_JOB, async () => {
    await runRetentionPurge(deps);
    return null;
  });
}

async function sweepExpiredExports(
  deps: RetentionPurgeDeps,
): Promise<{ expired: number; failures: number }> {
  const now = deps.clock.now();
  let expired = 0;
  let failures = 0;
  for (let pass = 0; pass < EXPORT_SWEEP_MAX_PASSES; pass += 1) {
    const due = await deps.store.listExpiredExports(now, EXPORT_SWEEP_BATCH);
    let expiredThisPass = 0;
    for (const ref of due) {
      const outcome = await expireListed(deps, ref);
      if (outcome === "expired") {
        expired += 1;
        expiredThisPass += 1;
      } else if (outcome === "failed") {
        failures += 1;
      }
    }
    // Stop when the backlog is drained, or when a pass expires nothing (the same rows keep failing).
    if (due.length < EXPORT_SWEEP_BATCH || expiredThisPass === 0) break;
  }
  return { expired, failures };
}

/** `skipped`: the row is gone or no longer due. `failed`: the row stays ready and the next run tries it again. */
async function expireListed(
  deps: RetentionPurgeDeps,
  ref: ExpiredExportRef,
): Promise<"expired" | "skipped" | "failed"> {
  try {
    const record = await deps.exports.findById(ref.ownerId, ref.exportId);
    if (record === undefined) return "skipped";
    const done = await expireIfDue(
      { exports: deps.exports, blobs: deps.blobs, clock: deps.clock },
      record,
    );
    return done ? "expired" : "skipped";
  } catch (error) {
    // Only the export id is logged; the owner id stays out of the logs.
    const message = error instanceof Error ? error.message : String(error);
    deps.logger.warn({ exportId: ref.exportId, error: message }, "retention.export_failed");
    return "failed";
  }
}
