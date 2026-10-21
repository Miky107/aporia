/*
 * ADR-025: erasure is a tombstoned job.
 *
 * A request writes one row in security.erasures and queues one erase.scope job whose runAt is the end of the grace
 * period. Account scope revokes the account's browser sessions and personal access tokens at request time (ADR-041
 * decision c). The owner cancels only through the cancel route, while the row is pending and before graceUntil; a login
 * during the grace period does not cancel. Thread scope leaves the account signed in. When the job runs, the purge
 * removes the rows in one unit of work, deletes export bundles after the commit, and leaves the tombstone completed with
 * userId and targetId cleared and a counts-only report. Reruns and
 * cancelled tombstones are no-ops. Logs and reports carry counts and ids of the tombstone, never account identifiers.
 *
 * Known gaps: the queued job is not cancelled by id (the handler checks the tombstone instead); after completion the owner
 * is cleared and the account's credentials are gone, so its GET never reaches the tombstone (401 with the old token, 404
 * for any other caller). The same holds for the list: a completed tombstone has no owner, so it is not listed.
 */
import { createHash } from "node:crypto";
import type { Erasure } from "@aporia/core/generated";
import {
  type KeysetPosition,
  type Page,
  type PageOptions,
  cutPage,
  pageRequestOf,
  uuidPositionOf,
} from "../../domain/cursor.js";
import { DomainError, notFound } from "../../domain/errors.js";
import type { AuthStore } from "../../ports/auth-store.js";
import type { BlobStore } from "../../ports/blob-store.js";
import {
  ERASURE_JOB_KIND,
  type ErasureJobPayload,
  type ErasureRecord,
  type ErasureScope,
  type ErasureStore,
} from "../../ports/erasure-store.js";
import type { JobHandler, JobQueue } from "../../ports/jobs.js";
import type { Logger } from "../../ports/observability.js";
import type { ThreadRepository } from "../../ports/repositories.js";
import type { Clock, IdGenerator } from "../../ports/runtime.js";
import type { EraseOwnerMaterials } from "../materials/erase.js";
import { toErasure } from "./erasure-views.js";

export type ErasureRequest =
  { readonly scope: "account" } | { readonly scope: "thread"; readonly threadId: string };

export interface ErasureServiceDeps {
  readonly store: ErasureStore;
  readonly threads: ThreadRepository;
  readonly auth: Pick<AuthStore, "revokeSessions" | "revokePersonalTokens">;
  readonly jobs: JobQueue;
  readonly blobs: BlobStore;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly logger: Logger;
  /** Time between the request and the purge. */
  readonly graceMs: number;
  /**
   * Erases the owner's study materials (ADR-042). The purge does not cover the materials tables, so this runs first: its
   * rows and blobs must go while the tombstone is still pending, because a completed tombstone has lost its owner.
   */
  readonly eraseMaterials?: EraseOwnerMaterials | undefined;
}

export interface ErasureService {
  /** Tombstones the erasure and queues its job. Account scope also revokes the account's sessions and tokens now. */
  request(ownerId: string, request: ErasureRequest): Promise<Erasure>;
  /** Owner-scoped status. Throws not_found for unknown ids and for another account's erasure. */
  get(ownerId: string, erasureId: string): Promise<Erasure>;
  /** The account's erasures, newest first, one keyset page at a time. Completed erasures are not listed (see the header). */
  list(ownerId: string, options?: PageOptions): Promise<Page<Erasure>>;
  /** Cancels a pending erasure while its grace period holds. Throws not_found, or conflict once the period has passed. */
  cancel(ownerId: string, erasureId: string): Promise<Erasure>;
  /** Handler of the erase.scope job; registered with the worker by the composition root. */
  readonly handler: JobHandler<ErasureJobPayload>;
}

/** Binds the tombstone to its request without storing a reversible account identifier. */
export function scopeHashOf(
  erasureId: string,
  scope: ErasureScope,
  targetId: string | null,
): string {
  return createHash("sha256")
    .update([erasureId, scope, targetId ?? ""].join("\n"))
    .digest("hex");
}

export function createErasureService(deps: ErasureServiceDeps): ErasureService {
  return {
    request: (ownerId, request) => requestErasure(deps, ownerId, request),
    get: (ownerId, erasureId) => getErasure(deps, ownerId, erasureId),
    list: (ownerId, options) => listErasures(deps, ownerId, options),
    cancel: (ownerId, erasureId) => cancelErasure(deps, ownerId, erasureId),
    handler: createErasureHandler(deps),
  };
}

async function requestErasure(
  deps: ErasureServiceDeps,
  ownerId: string,
  request: ErasureRequest,
): Promise<Erasure> {
  const targetId = request.scope === "thread" ? request.threadId : null;
  if (targetId !== null && (await deps.threads.findById(ownerId, targetId)) === undefined)
    throw notFound("Thread");
  const now = deps.clock.now();
  const id = deps.ids.next();
  const outcome = await deps.store.insertPending({
    id,
    userId: ownerId,
    scope: request.scope,
    targetId,
    scopeHash: scopeHashOf(id, request.scope, targetId),
    requestedAt: now,
    graceUntil: new Date(now.getTime() + deps.graceMs),
  });
  if (outcome.kind === "conflict")
    throw new DomainError("conflict", "An erasure of this account is already pending");
  await enqueueOrDiscard(deps, ownerId, outcome.record);
  // ADR-041 decision c: sessions and personal access tokens stop at request time. A later login does not cancel.
  if (request.scope === "account") {
    await deps.auth.revokeSessions(ownerId, now);
    await deps.auth.revokePersonalTokens(ownerId, now);
  }
  return toErasure(outcome.record);
}

/** The tombstone exists before the job does; if the job cannot be queued the tombstone is removed so the request can be retried. */
async function enqueueOrDiscard(
  deps: ErasureServiceDeps,
  ownerId: string,
  record: ErasureRecord,
): Promise<void> {
  try {
    await deps.jobs.enqueue(
      ERASURE_JOB_KIND,
      ownerId,
      { erasureId: record.id } satisfies ErasureJobPayload,
      { runAt: record.graceUntil, dedupeKey: `erase:${record.id}` },
    );
  } catch (error) {
    await deps.store.discardPending(record.id);
    throw error;
  }
}

async function getErasure(
  deps: ErasureServiceDeps,
  ownerId: string,
  erasureId: string,
): Promise<Erasure> {
  const record = await deps.store.find(ownerId, erasureId);
  if (record === undefined) throw notFound("Erasure");
  return toErasure(record);
}

const ERASURE_PAGE_DEFAULT = 50;
const ERASURE_PAGE_MAX = 200;

const positionOfErasure = (record: ErasureRecord): KeysetPosition => ({
  createdAt: record.requestedAt,
  id: record.id,
});

async function listErasures(
  deps: ErasureServiceDeps,
  ownerId: string,
  options: PageOptions = {},
): Promise<Page<Erasure>> {
  const request = pageRequestOf(options, ERASURE_PAGE_DEFAULT, ERASURE_PAGE_MAX);
  const fetched = await deps.store.listPage(
    ownerId,
    uuidPositionOf(request.cursor),
    request.limit + 1,
  );
  const page = cutPage(fetched, request.limit, positionOfErasure);
  return { items: page.items.map((record) => toErasure(record)), nextCursor: page.nextCursor };
}

async function cancelErasure(
  deps: ErasureServiceDeps,
  ownerId: string,
  erasureId: string,
): Promise<Erasure> {
  if ((await deps.store.find(ownerId, erasureId)) === undefined) throw notFound("Erasure");
  const cancelled = await deps.store.cancelPending(ownerId, erasureId, deps.clock.now());
  if (cancelled === undefined)
    throw new DomainError("conflict", "This erasure can no longer be cancelled");
  return toErasure(cancelled);
}

function createErasureHandler(deps: ErasureServiceDeps): JobHandler<ErasureJobPayload> {
  return async (job) => {
    const record = await deps.store.find(job.ownerId, job.payload.erasureId);
    // Completed tombstones lose their owner, so a rerun finds nothing; cancelled ones are skipped here.
    if (record === undefined || record.status !== "pending") return null;
    // Materials belong to the account, so only account scope erases them; a thread purge leaves them alone.
    // TODO(privacy thread erasure): export bundles that hold the thread's content are not swept by a thread purge yet.
    const materials =
      record.scope === "account" && deps.eraseMaterials !== undefined
        ? await deps.eraseMaterials(job.ownerId)
        : undefined;
    const outcome = await deps.store.purge({
      erasureId: record.id,
      userId: job.ownerId,
      scope: record.scope,
      targetId: record.targetId,
      scopeHash: record.scopeHash,
      now: deps.clock.now(),
    });
    if (outcome.status === "skipped") return null;
    const blobFailures = await deleteBlobs(deps.blobs, outcome.blobKeys);
    deps.logger.info(
      {
        erasureId: record.id,
        deleted: outcome.deleted,
        blobs: outcome.blobKeys.length,
        blobFailures,
        shredded: outcome.shredded,
      },
      "erasure.completed",
    );
    if (materials !== undefined && materials.failed > 0) {
      deps.logger.warn(
        { erasureId: record.id, failed: materials.failed },
        "erasure.material_blobs_failed",
      );
    }
    return null;
  };
}

/** Blob keys are not logged; a failed delete is counted. The rows are gone by now, so the job cannot be retried for it. */
async function deleteBlobs(blobs: BlobStore, keys: readonly string[]): Promise<number> {
  const results = await Promise.allSettled(keys.map((key) => blobs.delete(key)));
  return results.filter((result) => result.status === "rejected").length;
}
