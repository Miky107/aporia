import { apiFetch } from "../../session/api/apiRuntime";
import { ApiError, readProblem, sendRequest } from "../../session/api/http";
import type { FetchLike } from "../../session/api/http";
import type { MaterialAccepted, MaterialGitInput, MaterialHit, MaterialView } from "./types";

// Data-layer client for learner study materials (ADR-042). Every request carries the session cookie and nothing else.
// The paths below are not in contracts/openapi.yaml yet; they follow the REST layout of the other routes.

const MATERIALS_PATH = "/materials";
const OCTET_STREAM = "application/octet-stream";

/** 202 queues a new material; 200 returns the existing material when the owner already had identical content. */
const ACCEPTED_STATUSES: readonly number[] = [200, 202];

/** Options for uploadMaterial. `fetchImpl` is the test seam; the other functions take it as their last argument. */
export interface UploadOptions {
  /** Cancels the upload. An aborted request rejects with the fetch AbortError, not an ApiError. */
  readonly signal?: AbortSignal;
  readonly fetchImpl?: FetchLike;
}

/** Reads a 2xx JSON body as T. No runtime schema exists for materials yet, so the body is trusted to match the type. */
async function readJson<T>(response: Response): Promise<T> {
  const data: unknown = await response.json();
  return data as T;
}

/** Maps an accepted import to `{ created, material }`: 202 is new, 200 is the existing material. */
async function readAccepted(response: Response): Promise<MaterialAccepted> {
  const material = await readJson<MaterialView>(response);
  return { created: response.status === 202, material };
}

function materialPath(materialId: string): string {
  return `${MATERIALS_PATH}/${encodeURIComponent(materialId)}`;
}

/** Appends `?...` only when the query has entries, so calls without options keep a bare path. */
function withQuery(path: string, query: URLSearchParams): string {
  const search = query.toString();
  return search === "" ? path : `${path}?${search}`;
}

function withLimit(query: URLSearchParams, limit: number | undefined): URLSearchParams {
  if (limit !== undefined) {
    query.set("limit", String(limit));
  }
  return query;
}

/**
 * POST /materials: uploads the file as the raw request body. The MIME type travels in Content-Type (octet-stream when the
 * file has none) and the name in X-Filename, percent-encoded so the header value stays ASCII. fetch cannot report upload
 * progress, so this call reports none.
 */
export async function uploadMaterial(
  file: File,
  options: UploadOptions = {},
): Promise<MaterialAccepted> {
  const fetchImpl: FetchLike = options.fetchImpl ?? fetch;
  const init: RequestInit = {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": file.type === "" ? OCTET_STREAM : file.type,
      "x-filename": encodeURIComponent(file.name),
    },
    body: file,
    signal: options.signal ?? null,
  };
  const response = await apiFetch(fetchImpl, MATERIALS_PATH, init);
  if (!ACCEPTED_STATUSES.includes(response.status)) {
    throw new ApiError(response.status, MATERIALS_PATH, await readProblem(response));
  }
  return readAccepted(response);
}

/** POST /materials/url: imports a web page as a material. */
export async function importMaterialUrl(
  url: string,
  fetchImpl?: FetchLike,
): Promise<MaterialAccepted> {
  const response = await sendRequest(
    { method: "POST", path: `${MATERIALS_PATH}/url`, body: { url }, okStatuses: ACCEPTED_STATUSES },
    fetchImpl,
  );
  return readAccepted(response);
}

/** POST /materials/git: imports a git tree, at `ref` when one is given, otherwise at the default branch. */
export async function importMaterialGit(
  input: MaterialGitInput,
  fetchImpl?: FetchLike,
): Promise<MaterialAccepted> {
  const body = input.ref === undefined ? { url: input.url } : { url: input.url, ref: input.ref };
  const response = await sendRequest(
    { method: "POST", path: `${MATERIALS_PATH}/git`, body, okStatuses: ACCEPTED_STATUSES },
    fetchImpl,
  );
  return readAccepted(response);
}

/** GET /materials: the owner's materials, most recent first. `limit` is optional. */
export async function listMaterials(
  limit?: number,
  fetchImpl?: FetchLike,
): Promise<readonly MaterialView[]> {
  const path = withQuery(MATERIALS_PATH, withLimit(new URLSearchParams(), limit));
  const response = await sendRequest({ method: "GET", path, okStatuses: [200] }, fetchImpl);
  // The API wraps the list as { items } (MaterialListSchema).
  return (await readJson<{ readonly items: readonly MaterialView[] }>(response)).items;
}

/** GET /materials/{materialId}: one material of the owner. */
export async function getMaterial(
  materialId: string,
  fetchImpl?: FetchLike,
): Promise<MaterialView> {
  const response = await sendRequest(
    { method: "GET", path: materialPath(materialId), okStatuses: [200] },
    fetchImpl,
  );
  return readJson<MaterialView>(response);
}

/** DELETE /materials/{materialId}: removes the material and its passages. Resolves on 204. */
export async function deleteMaterial(materialId: string, fetchImpl?: FetchLike): Promise<void> {
  await sendRequest(
    { method: "DELETE", path: materialPath(materialId), okStatuses: [204] },
    fetchImpl,
  );
}

/** GET /materials/search?q=...: ranked passages across the owner's materials. `limit` is optional. */
export async function searchMaterials(
  query: string,
  limit?: number,
  fetchImpl?: FetchLike,
): Promise<readonly MaterialHit[]> {
  const path = withQuery(
    `${MATERIALS_PATH}/search`,
    withLimit(new URLSearchParams({ q: query }), limit),
  );
  const response = await sendRequest({ method: "GET", path, okStatuses: [200] }, fetchImpl);
  // The API wraps the hits as { items } (MaterialSearchSchema).
  return (await readJson<{ readonly items: readonly MaterialHit[] }>(response)).items;
}
