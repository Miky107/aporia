import type { ExportJob } from "@aporia/core/generated";
import type { ExportRecord } from "../../ports/export-repository.js";
import { EXPORT_FORMAT } from "../../ports/export.js";

export interface IssuedDownload {
  readonly token: string;
  readonly expiresAt: Date;
}

/** The wire shape of an export job (ExportJobSchema). `download` is present only with an issued token. */
export function toExportJob(record: ExportRecord, download?: IssuedDownload): ExportJob {
  return {
    id: record.id,
    status: record.status,
    format: EXPORT_FORMAT,
    requestedAt: record.requestedAt.toISOString(),
    completedAt: isoOrNull(record.completedAt),
    expiresAt: isoOrNull(record.expiresAt),
    progress: record.progress,
    sizeBytes: record.sizeBytes,
    ...(download === undefined
      ? {}
      : { download: { token: download.token, expiresAt: download.expiresAt.toISOString() } }),
  };
}

function isoOrNull(value: Date | null): string | null {
  return value === null ? null : value.toISOString();
}
