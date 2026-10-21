import { createHash, type Hash } from "node:crypto";
import type { BlobStore } from "../../ports/blob-store.js";
import type { ExportJobPayload, ExportSection } from "../../ports/export.js";
import type { ReadyExport, ExportRepository } from "../../ports/export-repository.js";
import type { JobHandler } from "../../ports/jobs.js";
import type { Logger } from "../../ports/observability.js";
import type { Clock } from "../../ports/runtime.js";
import { bundleEntries } from "./bundle.js";
import { ZipError, type ZipErrorCode } from "./zip-format.js";
import { writeZip } from "./zip-writer.js";

export interface BundleJobDeps {
  readonly exports: ExportRepository;
  readonly blobs: BlobStore;
  readonly sections: readonly ExportSection[];
  readonly clock: Clock;
  readonly logger: Logger;
  readonly ttlMs: number;
}

/**
 * Handler of the export.bundle job. Builds the archive, stores it under `<exportId>.zip` and marks the row ready. A
 * failure marks the row failed and logs only an error code; an abort (shutdown or timeout) rethrows so the job runner
 * settles the attempt. The handler never returns a result reference: the object key stays internal.
 */
export function createBundleHandler(deps: BundleJobDeps): JobHandler<ExportJobPayload> {
  return (job, ctx) => runBundle(deps, job.ownerId, job.payload.exportId, ctx.signal);
}

async function runBundle(
  deps: BundleJobDeps,
  ownerId: string,
  exportId: string,
  signal: AbortSignal,
): Promise<null> {
  const record = await deps.exports.findById(ownerId, exportId);
  if (record === undefined || (record.status !== "queued" && record.status !== "running"))
    return null;
  await deps.exports.markRunning(ownerId, exportId);
  const key = `${exportId}.zip`;
  try {
    const ready = await writeBundle(deps, { ownerId, exportId, key, signal });
    await deps.exports.markReady(ownerId, exportId, ready);
    return null;
  } catch (error) {
    await deps.blobs.delete(key).catch(() => undefined);
    if (signal.aborted) throw error;
    await deps.exports.markFailed(ownerId, exportId, deps.clock.now());
    deps.logger.error({ exportId, code: errorCode(error) }, "export.failed");
    return null;
  }
}

interface WriteRequest {
  readonly ownerId: string;
  readonly exportId: string;
  readonly key: string;
  readonly signal: AbortSignal;
}

async function writeBundle(deps: BundleJobDeps, request: WriteRequest): Promise<ReadyExport> {
  const generatedAt = deps.clock.now();
  const hash = createHash("sha256");
  const entries = bundleEntries(deps.sections, { ...request, generatedAt });
  const { sizeBytes } = await deps.blobs.put(
    request.key,
    digesting(writeZip(entries, request.signal), hash),
  );
  const completedAt = deps.clock.now();
  return {
    blobKey: request.key,
    sizeBytes,
    sha256: hash.digest("hex"),
    completedAt,
    expiresAt: new Date(completedAt.getTime() + deps.ttlMs),
  };
}

async function* digesting(
  chunks: AsyncIterable<Uint8Array>,
  hash: Hash,
): AsyncGenerator<Uint8Array> {
  for await (const chunk of chunks) {
    hash.update(chunk);
    yield chunk;
  }
}

function errorCode(error: unknown): ZipErrorCode | "unknown" {
  return error instanceof ZipError ? error.code : "unknown";
}
