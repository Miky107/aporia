import type { ExportJob } from "@aporia/core/generated";
import {
  type KeysetPosition,
  type Page,
  type PageOptions,
  cutPage,
  pageRequestOf,
  uuidPositionOf,
} from "../../domain/cursor.js";
import type { BlobStore } from "../../ports/blob-store.js";
import { EXPORT_JOB_KIND, type ExportJobPayload, type ExportSection } from "../../ports/export.js";
import type { ExportRecord, ExportRepository } from "../../ports/export-repository.js";
import type { JobHandler, JobQueue } from "../../ports/jobs.js";
import type { Logger } from "../../ports/observability.js";
import type { Clock, IdGenerator } from "../../ports/runtime.js";
import { createBundleHandler } from "./export-job.js";
import { type DownloadOutcome, resolveDownload } from "./export-download.js";
import { type ExpiryDeps, expireIfDue } from "./export-expiry.js";
import { DOWNLOAD_TOKEN_TTL_MS, digestToken, newExportToken } from "./export-token.js";
import { toExportJob } from "./export-views.js";

const EXPORT_PAGE_DEFAULT = 50;
const EXPORT_PAGE_MAX = 200;

export interface ExportServiceDeps {
  readonly exports: ExportRepository;
  readonly blobs: BlobStore;
  readonly jobs: JobQueue;
  readonly sections: readonly ExportSection[];
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly logger: Logger;
  /** How long a ready bundle stays downloadable. */
  readonly ttlMs: number;
}

export interface ExportService {
  /** Starts a bundle, or returns the owner's open one. Never issues a token. */
  requestExport(ownerId: string): Promise<ExportJob>;
  /** Status of one export; a ready export carries a fresh single-use token. Undefined when not the owner's. */
  getExport(ownerId: string, exportId: string): Promise<ExportJob | undefined>;
  /** The owner's exports, newest first. Listed items never carry a download token; each one is read with `getExport` for that. */
  listExports(ownerId: string, options?: PageOptions): Promise<Page<ExportJob>>;
  download(ownerId: string, exportId: string, token: string): Promise<DownloadOutcome>;
  /** Expires the export if its bundle is past its lifetime. Returns whether this call expired it. */
  expireDue(ownerId: string, exportId: string): Promise<boolean>;
  /** Handler of the export.bundle job; registered with the worker by the composition root. */
  readonly bundleHandler: JobHandler<ExportJobPayload>;
}

export function createExportService(deps: ExportServiceDeps): ExportService {
  const expiry: ExpiryDeps = deps;
  return {
    requestExport: (ownerId) => requestExport(deps, ownerId),
    getExport: (ownerId, exportId) => getExport(deps, expiry, ownerId, exportId),
    listExports: (ownerId, options) => listExports(expiry, ownerId, options),
    download: (ownerId, exportId, token) => resolveDownload(expiry, ownerId, exportId, token),
    expireDue: (ownerId, exportId) => expireDue(expiry, ownerId, exportId),
    bundleHandler: createBundleHandler(deps),
  };
}

async function requestExport(deps: ExportServiceDeps, ownerId: string): Promise<ExportJob> {
  const { record, created } = await deps.exports.createOpen({
    ownerId,
    id: deps.ids.next(),
    now: deps.clock.now(),
  });
  if (!created) return toExportJob(record);
  try {
    const job = await deps.jobs.enqueue(EXPORT_JOB_KIND, ownerId, {
      exportId: record.id,
    } satisfies ExportJobPayload);
    await deps.exports.attachJob(ownerId, record.id, job.id);
    return toExportJob({ ...record, jobId: job.id });
  } catch (error) {
    await deps.exports.markFailed(ownerId, record.id, deps.clock.now());
    throw error;
  }
}

async function getExport(
  deps: ExportServiceDeps,
  expiry: ExpiryDeps,
  ownerId: string,
  exportId: string,
): Promise<ExportJob | undefined> {
  const record = await deps.exports.findById(ownerId, exportId);
  if (record === undefined) return undefined;
  if (await expireIfDue(expiry, record))
    return toExportJob({ ...record, status: "expired", blobKey: null, tokenHash: null });
  if (record.status !== "ready") return toExportJob(record);
  const token = newExportToken();
  const expiresAt = new Date(deps.clock.now().getTime() + DOWNLOAD_TOKEN_TTL_MS);
  await deps.exports.issueToken(ownerId, exportId, { tokenHash: digestToken(token), expiresAt });
  return toExportJob(record, { token, expiresAt });
}

const positionOfExport = (record: ExportRecord): KeysetPosition => ({
  createdAt: record.requestedAt,
  id: record.id,
});

async function listExports(
  expiry: ExpiryDeps,
  ownerId: string,
  options: PageOptions = {},
): Promise<Page<ExportJob>> {
  const request = pageRequestOf(options, EXPORT_PAGE_DEFAULT, EXPORT_PAGE_MAX);
  const fetched = await expiry.exports.listPage(
    ownerId,
    uuidPositionOf(request.cursor),
    request.limit + 1,
  );
  const page = cutPage(fetched, request.limit, positionOfExport);
  const items = await Promise.all(page.items.map((record) => listedExport(expiry, record)));
  return { items, nextCursor: page.nextCursor };
}

/** A listed export past its lifetime reads as expired, as the single read does. It is never given a token here. */
async function listedExport(expiry: ExpiryDeps, record: ExportRecord): Promise<ExportJob> {
  if (await expireIfDue(expiry, record))
    return toExportJob({ ...record, status: "expired", blobKey: null, tokenHash: null });
  return toExportJob(record);
}

async function expireDue(expiry: ExpiryDeps, ownerId: string, exportId: string): Promise<boolean> {
  const record = await expiry.exports.findById(ownerId, exportId);
  return record !== undefined && (await expireIfDue(expiry, record));
}
