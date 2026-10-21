import { MaterialListSchema, MaterialSchema, MaterialSearchSchema } from "@aporia/core/generated";
import type { Context } from "hono";
import { z } from "zod";
import {
  MaterialRejected,
  type MaterialRejectionCode,
} from "../../application/materials/errors.js";
import {
  MATERIAL_LIST_MAX,
  MATERIAL_SEARCH_QUERY_MAX,
} from "../../application/materials/limits.js";
import type { MaterialAccepted, MaterialsService } from "../../ports/materials.js";
import { requirePrincipal } from "../access.js";
import type { AppEnv } from "../env.js";
import { HttpProblem } from "../problem.js";
import { jsonResponse } from "../responses.js";
import { API_BASE_PATH, defineRoute, type RouteEntry, type RouteResult } from "../route.js";
import { parseWith } from "../validation.js";

export interface MaterialRouteServices {
  readonly materials: MaterialsService;
}

/**
 * The raw upload streams its body and the service caps it (25 MiB), so the app-wide text cap must not apply to it. Only
 * this exact POST is exempt; the JSON intake routes keep the text cap.
 */
export const MATERIAL_UPLOAD_PATH = `${API_BASE_PATH}/materials`;

const DEFAULT_PAGE_SIZE = 20;
/** Longest URL or repository address accepted in a JSON body. The service still judges what it may fetch. */
const ADDRESS_MAX_LENGTH = 2048;
const REF_MAX_LENGTH = 200;
const FILENAME_HEADER = "x-filename";

const REJECTION_TITLES: Readonly<Record<MaterialRejectionCode, string>> = {
  "too-large": "Material too large",
  "unsupported-type": "Unsupported material type",
  empty: "Empty material",
  "url-invalid": "Invalid address",
  "url-blocked": "Address not allowed",
  "fetch-failed": "Could not fetch the address",
  "git-url-not-allowed": "Repository address not allowed",
  "git-failed": "Could not read the repository",
};

const materialParamsSchema = z.object({ materialId: z.uuid() });
const limitSchema = z.coerce
  .number()
  .int()
  .min(1)
  .max(MATERIAL_LIST_MAX)
  .default(DEFAULT_PAGE_SIZE);
const listQuerySchema = z.object({ limit: limitSchema });
const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(MATERIAL_SEARCH_QUERY_MAX),
  limit: limitSchema,
});
const importUrlBodySchema = z.strictObject({
  url: z.string().trim().min(1).max(ADDRESS_MAX_LENGTH),
});
const importGitBodySchema = z.strictObject({
  url: z.string().trim().min(1).max(ADDRESS_MAX_LENGTH),
  ref: z.string().min(1).max(REF_MAX_LENGTH).regex(/^[^-]/u).optional(),
});

/**
 * Study material routes (ADR-042). Every route is owner-scoped: the service only ever sees the signed-in user's id.
 * Order matters: GET /materials/search is registered before GET /materials/{materialId}, or the id check would answer first.
 */
export function materialRoutes(services: MaterialRouteServices): readonly RouteEntry[] {
  const service = services.materials;
  return [
    ...materialIntakeRoutes(service),
    ...materialReadRoutes(service),
    ...materialItemRoutes(service),
  ];
}

function materialIntakeRoutes(service: MaterialsService): readonly RouteEntry[] {
  return [
    uploadRoute(service),
    defineRoute({
      operationId: "importMaterialUrl",
      method: "post",
      path: "/materials/url",
      body: importUrlBodySchema,
      responses: { 200: MaterialSchema, 202: MaterialSchema },
      handler: async ({ body, userId }) =>
        acceptedResult(await withRejections(() => service.importUrl(userId, body.url))),
    }),
    defineRoute({
      operationId: "importMaterialGit",
      method: "post",
      path: "/materials/git",
      body: importGitBodySchema,
      responses: { 200: MaterialSchema, 202: MaterialSchema },
      handler: async ({ body, userId }) =>
        acceptedResult(await withRejections(() => service.importGit(userId, gitInput(body)))),
    }),
  ];
}

/** Raw streamed body: the service reads and caps it. Hand-written because `defineRoute` never sees the request. */
function uploadRoute(service: MaterialsService): RouteEntry {
  return {
    operationId: "uploadMaterial",
    method: "post",
    path: "/materials",
    access: "principal",
    handle: async (c) => {
      const { userId } = requirePrincipal(c);
      const body = c.req.raw.body;
      if (body === null) {
        throw new HttpProblem(
          { status: 400, code: "empty-body", title: "Empty body" },
          "The request has no body",
        );
      }
      const upload = {
        filename: uploadFilename(c),
        contentType: c.req.header("content-type"),
        body: byteChunks(body),
      };
      const result = acceptedResult(await withRejections(() => service.upload(userId, upload)));
      return jsonResponse(
        parseWith(MaterialSchema, result.body, "response"),
        result.status,
        result.headers,
      );
    },
  };
}

function materialReadRoutes(service: MaterialsService): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "listMaterials",
      method: "get",
      path: "/materials",
      query: listQuerySchema,
      responses: { 200: MaterialListSchema },
      handler: async ({ query, userId }) => ({
        status: 200,
        body: { items: await service.list(userId, query.limit) },
      }),
    }),
    defineRoute({
      operationId: "searchMaterials",
      method: "get",
      path: "/materials/search",
      query: searchQuerySchema,
      responses: { 200: MaterialSearchSchema },
      handler: async ({ query, userId }) => ({
        status: 200,
        body: { items: await service.search(userId, query.q, query.limit) },
      }),
    }),
  ];
}

function materialItemRoutes(service: MaterialsService): readonly RouteEntry[] {
  return [
    defineRoute({
      operationId: "getMaterial",
      method: "get",
      path: "/materials/{materialId}",
      params: materialParamsSchema,
      responses: { 200: MaterialSchema },
      handler: async ({ params, userId }) => {
        const material = await service.get(userId, params.materialId);
        if (material === undefined) throw materialNotFound();
        return { status: 200, body: material };
      },
    }),
    defineRoute({
      operationId: "deleteMaterial",
      method: "delete",
      path: "/materials/{materialId}",
      params: materialParamsSchema,
      responses: { 204: null },
      handler: async ({ params, userId }) => {
        if (!(await service.remove(userId, params.materialId))) throw materialNotFound();
        return { status: 204 };
      },
    }),
  ];
}

/** 202 with a Location when the material was created; 200 with the existing material when the content was already owned. */
function acceptedResult(accepted: MaterialAccepted): RouteResult {
  if (!accepted.created) return { status: 200, body: accepted.material };
  return {
    status: 202,
    body: accepted.material,
    headers: { location: `${API_BASE_PATH}/materials/${accepted.material.id}` },
  };
}

/** The service takes `ref` only when the learner gave one; zod's inferred optional also admits `undefined`. */
function gitInput(body: z.output<typeof importGitBodySchema>): {
  readonly url: string;
  readonly ref?: string;
} {
  return body.ref === undefined ? { url: body.url } : { url: body.url, ref: body.ref };
}

/**
 * Adapts the request's web stream to the async iterable the service reads. Stopping early cancels the stream, so an
 * oversize or refused upload releases the connection's body.
 */
async function* byteChunks(stream: ReadableStream<Uint8Array>): AsyncGenerator<Uint8Array> {
  const reader = stream.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      yield value;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

/** The X-Filename header, percent-decoded. A missing or blank header means no filename. */
function uploadFilename(c: Context<AppEnv>): string | undefined {
  const raw = c.req.header(FILENAME_HEADER);
  if (raw === undefined || raw.trim() === "") return undefined;
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new HttpProblem(
      { status: 400, code: "invalid-filename", title: "Invalid filename" },
      "The X-Filename header is not valid percent-encoding",
    );
  }
}

function rejectionProblem(error: MaterialRejected): HttpProblem {
  return new HttpProblem(
    { status: error.status, code: error.code, title: REJECTION_TITLES[error.code] },
    error.message,
  );
}

/** Maps learner-facing refusals to problems. Any other error stays an internal failure. */
async function withRejections<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof MaterialRejected) throw rejectionProblem(error);
    throw error;
  }
}

/** Also answers for another learner's id, so foreign materials are indistinguishable from unknown ones. */
function materialNotFound(): HttpProblem {
  return new HttpProblem(
    { status: 404, code: "not-found", title: "Not found" },
    "No material matches this id",
  );
}
