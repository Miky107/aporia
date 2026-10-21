import { ExportJobSchema, ExportListSchema } from "@aporia/core/generated";
import { z } from "zod";
import type { DownloadOutcome } from "../../application/export/export-download.js";
import type { AppServices } from "../../application/services.js";
import { DOMAIN_PROBLEMS, HttpProblem, type ProblemTemplate } from "../problem.js";
import { defineRoute, type RouteEntry, type RouteResult } from "../route.js";
import { pageQuerySchema } from "../schemas/requests.js";

const EXPORT_GONE: ProblemTemplate = {
  status: 410,
  code: "export-gone",
  title: "Export no longer available",
};

/** Ids that match no row answer 404 from the service, so the path only needs to be a bounded string. */
const exportParamsSchema = z.object({ exportId: z.string().min(1).max(64) });
const downloadQuerySchema = z.object({ token: z.string().min(32).max(128) });

/** The export routes of aporia-export/v1 (see contracts/openapi.yaml, tag data). */
export function exportRoutes(services: Pick<AppServices, "exports">): readonly RouteEntry[] {
  const service = services.exports;
  return [
    defineRoute({
      operationId: "requestExport",
      method: "post",
      path: "/me/export",
      responses: { 202: ExportJobSchema },
      handler: async ({ userId }) => ({ status: 202, body: await service.requestExport(userId) }),
    }),
    defineRoute({
      operationId: "listExports",
      method: "get",
      path: "/me/exports",
      query: pageQuerySchema,
      responses: { 200: ExportListSchema },
      handler: async ({ query, userId }) => ({
        status: 200,
        body: await service.listExports(userId, query),
      }),
    }),
    defineRoute({
      operationId: "getExport",
      method: "get",
      path: "/me/exports/{exportId}",
      params: exportParamsSchema,
      responses: { 200: ExportJobSchema },
      handler: async ({ params, userId }) => {
        const job = await service.getExport(userId, params.exportId);
        if (job === undefined) throw new HttpProblem(DOMAIN_PROBLEMS.not_found, "No such export");
        return { status: 200, body: job };
      },
    }),
    defineRoute({
      operationId: "downloadExport",
      method: "get",
      path: "/me/exports/{exportId}/download",
      params: exportParamsSchema,
      query: downloadQuerySchema,
      responses: { 200: null },
      handler: async ({ params, query, userId }) => {
        const outcome = await service.download(userId, params.exportId, query.token);
        return downloadResult(outcome);
      },
    }),
  ];
}

function downloadResult(outcome: DownloadOutcome): RouteResult {
  if (outcome.kind === "missing")
    throw new HttpProblem(DOMAIN_PROBLEMS.not_found, "No such export or download token");
  if (outcome.kind === "gone")
    throw new HttpProblem(EXPORT_GONE, "This download was used, has expired or was removed");
  return {
    status: 200,
    stream: {
      contentType: "application/zip",
      length: outcome.blob.sizeBytes,
      filename: `aporia-export-${outcome.export.id}.zip`,
      chunks: outcome.blob.chunks,
    },
  };
}
