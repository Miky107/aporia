import type { z } from "zod";

// The OpenAPI server base is /v1; the browser reaches it through the dev proxy at /api (vite.config.ts).
export const API_BASE_PATH = "/api/v1";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, path: string) {
    super(`API request to ${path} failed with status ${String(status)}`);
    this.name = "ApiError";
    this.status = status;
  }
}

export interface ApiRequest {
  readonly method: "GET" | "POST";
  /** Path relative to API_BASE_PATH, starting with "/". */
  readonly path: string;
  readonly body?: unknown;
  /** Statuses treated as success. Anything else throws ApiError. */
  readonly okStatuses: readonly number[];
}

const ACCEPT_HEADERS = { accept: "application/json" };
const JSON_HEADERS = { "content-type": "application/json", accept: "application/json" };

function buildInit(request: ApiRequest): RequestInit {
  if (request.body === undefined) {
    return { method: request.method, headers: ACCEPT_HEADERS };
  }
  return {
    method: request.method,
    headers: JSON_HEADERS,
    body: JSON.stringify(request.body),
  };
}

export async function sendRequest(
  request: ApiRequest,
  fetchImpl: FetchLike = fetch,
): Promise<Response> {
  const response = await fetchImpl(API_BASE_PATH + request.path, buildInit(request));
  if (!request.okStatuses.includes(response.status)) {
    throw new ApiError(response.status, request.path);
  }
  return response;
}

/** Sends a request and validates the JSON response body against `schema`. */
export async function requestJson<S extends z.ZodType>(
  request: ApiRequest,
  schema: S,
  fetchImpl?: FetchLike,
): Promise<z.output<S>> {
  const response = await sendRequest(request, fetchImpl);
  const data: unknown = await response.json();
  return schema.parse(data);
}
