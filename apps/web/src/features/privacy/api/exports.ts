import type { FetchLike } from "../../session/api/http";
import { pageQuery, requestBlob, requestJson } from "./http";
import type { KeysetPage } from "./http";
import type { ExportJob, ExportList } from "./types";

function exportPath(exportId: string): string {
  return `/me/exports/${encodeURIComponent(exportId)}`;
}

/** POST /me/export: starts the aporia-export/v1 bundle, or returns the open job when one exists (202). */
export function requestExport(fetchImpl?: FetchLike): Promise<ExportJob> {
  return requestJson<ExportJob>({ method: "POST", path: "/me/export" }, fetchImpl);
}

/** GET /me/exports: one keyset page of past export jobs, newest first. Items carry no download token. */
export function listExports(page: KeysetPage = {}, fetchImpl?: FetchLike): Promise<ExportList> {
  return requestJson<ExportList>(
    { method: "GET", path: "/me/exports", query: pageQuery(page) },
    fetchImpl,
  );
}

/** GET /me/exports/{exportId}: job status. `download` is present only when the job is ready. */
export function getExport(exportId: string, fetchImpl?: FetchLike): Promise<ExportJob> {
  return requestJson<ExportJob>({ method: "GET", path: exportPath(exportId) }, fetchImpl);
}

/**
 * GET /me/exports/{exportId}/download?token=...: the ZIP bundle as a Blob.
 * The token is single-use and travels only in the query string. It is never logged and never copied into an error.
 */
export function downloadExport(
  exportId: string,
  token: string,
  fetchImpl?: FetchLike,
): Promise<Blob> {
  return requestBlob(
    {
      method: "GET",
      path: `${exportPath(exportId)}/download`,
      query: new URLSearchParams({ token }),
      accept: "application/zip, application/problem+json",
    },
    fetchImpl,
  );
}
