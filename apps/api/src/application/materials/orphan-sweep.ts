import type { BlobStore } from "../../ports/blob-store.js";
import type { JobQueue, JobWorker } from "../../ports/jobs.js";
import type { Logger } from "../../ports/observability.js";
import type { MaterialsStore } from "../../ports/materials-store.js";
import type { Clock } from "../../ports/runtime.js";
import { RETENTION_JOB_OWNER_ID } from "../lifecycle/retention-policy.js";
import { MATERIAL_BLOB_PREFIX } from "./intake.js";

/** Daily sweep of material blobs that no row points to (ADR-042, open question 9). Closes the gap left by a purge that races an ingest. */
export const ORPHAN_SWEEP_JOB = "materials.orphan-sweep";

/**
 * A blob younger than this is never swept. Intake writes the blob before it inserts the row, so a fresh blob without a row
 * may simply be mid-commit. A day is far longer than any intake takes.
 */
export const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000;

/** Keys checked per cross-owner lookup. */
export const ORPHAN_SWEEP_BATCH = 200;

/** `scheduledFor` is the UTC day the run is for. It names the run in the logs; the dedupe key is built from the same day. */
export interface OrphanSweepPayload {
  readonly scheduledFor: string;
}

export interface OrphanSweepDeps {
  readonly store: Pick<MaterialsStore, "keysWithRows">;
  readonly blobs: BlobStore;
  readonly jobs: JobQueue;
  readonly clock: Clock;
  readonly logger: Logger;
}

export interface OrphanSweepReport {
  readonly scanned: number;
  /** Blobs too fresh to judge. They are left alone this run. */
  readonly withinGrace: number;
  /** Old blobs that a material row still points to. */
  readonly referenced: number;
  readonly deleted: number;
}

/** The first instant of the UTC day after `now`. */
export function nextOrphanSweepRunAt(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

/**
 * Queues the sweep to run at `runAt`. The dedupe key is the UTC day, so the run's own reschedule and a boot-time enqueue
 * land on the same open job instead of adding a second chain.
 */
export async function scheduleOrphanSweep(jobs: JobQueue, runAt: Date): Promise<void> {
  const day = runAt.toISOString().slice(0, 10);
  const payload: OrphanSweepPayload = { scheduledFor: day };
  await jobs.enqueue(ORPHAN_SWEEP_JOB, RETENTION_JOB_OWNER_ID, payload, {
    runAt,
    dedupeKey: `${ORPHAN_SWEEP_JOB}:${day}`,
  });
}

/** Boot-time bootstrap. Safe on every start: the dedupe key makes it join the chain's open job rather than start another. */
export function bootstrapOrphanSweep(deps: Pick<OrphanSweepDeps, "jobs" | "clock">): Promise<void> {
  return scheduleOrphanSweep(deps.jobs, nextOrphanSweepRunAt(deps.clock.now()));
}

/**
 * One sweep. It schedules the next day's run first, then deletes material blobs that are older than the grace period and
 * have no material row. The lookup returns keys only and crosses owners on purpose, because the sweep runs as the system.
 * Idempotent: a retried run finds nothing new to delete.
 */
export async function runOrphanSweep(deps: OrphanSweepDeps): Promise<OrphanSweepReport> {
  const now = deps.clock.now();
  // Scheduled first, so a run that fails part way still leaves tomorrow's run queued.
  await scheduleOrphanSweep(deps.jobs, nextOrphanSweepRunAt(now));
  const cutoff = now.getTime() - ORPHAN_GRACE_MS;
  let scanned = 0;
  let withinGrace = 0;
  const candidates: string[] = [];
  for await (const entry of deps.blobs.list(MATERIAL_BLOB_PREFIX)) {
    scanned += 1;
    if (entry.modifiedAt.getTime() > cutoff) {
      withinGrace += 1;
    } else {
      candidates.push(entry.key);
    }
  }
  let referenced = 0;
  let deleted = 0;
  for (let start = 0; start < candidates.length; start += ORPHAN_SWEEP_BATCH) {
    const batch = candidates.slice(start, start + ORPHAN_SWEEP_BATCH);
    const live = await deps.store.keysWithRows(batch);
    for (const key of batch) {
      if (live.has(key)) {
        referenced += 1;
        continue;
      }
      await deps.blobs.delete(key);
      deleted += 1;
    }
  }
  const report: OrphanSweepReport = { scanned, withinGrace, referenced, deleted };
  deps.logger.info({ ...report }, ORPHAN_SWEEP_JOB);
  return report;
}

/** Registers the sweep handler. The payload is informational; the run reads only the blob store and the key lookup. */
export function registerOrphanSweep(worker: JobWorker, deps: OrphanSweepDeps): void {
  worker.register<OrphanSweepPayload>(ORPHAN_SWEEP_JOB, async () => {
    await runOrphanSweep(deps);
    return null;
  });
}
