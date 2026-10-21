import type { z } from "zod";

// The OpenAPI server base is /v1; the browser reaches it through the dev proxy at /api (vite.config.ts).
export const API_BASE_PATH = "/api/v1";

/** Problem type prefix the API emits (RFC 9457); the code is the suffix. */
const PROBLEM_TYPE_PREFIX = "https://aporia.dev/problems/";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ProblemDetails {
  /** Machine code from the problem `type`, such as "rate-limited"; null when the body is not a problem. */
  readonly code: string | null;
  /** Seconds from a digits-only Retry-After header; null when absent or not numeric. */
  readonly retryAfterSeconds: number | null;
}

const NO_PROBLEM: ProblemDetails = { code: null, retryAfterSeconds: null };

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly retryAfterSeconds: number | null;

  constructor(status: number, path: string, problem: ProblemDetails = NO_PROBLEM) {
    super(`API request to ${path} failed with status ${String(status)}`);
    this.name = "ApiError";
    this.status = status;
    this.code = problem.code;
    this.retryAfterSeconds = problem.retryAfterSeconds;
  }
}

export interface ApiRequest {
  readonly method: "GET" | "POST" | "PATCH" | "DELETE";
  /** Path relative to API_BASE_PATH, starting with "/". */
  readonly path: string;
  readonly body?: unknown;
  /** Statuses treated as success. Anything else throws ApiError. */
  readonly okStatuses: readonly number[];
}

const ACCEPT_HEADERS = { accept: "application/json" };
const JSON_HEADERS = { "content-type": "application/json", accept: "application/json" };

/**
 * Every request carries the session cookie and nothing else: the browser never reads or sends a token.
 */
function buildInit(request: ApiRequest): RequestInit {
  const headers = request.body === undefined ? ACCEPT_HEADERS : JSON_HEADERS;
  const init: RequestInit = { method: request.method, headers, credentials: "include" };
  if (request.body === undefined) {
    return init;
  }
  return { ...init, body: JSON.stringify(request.body) };
}

function codeFromProblem(body: unknown): string | null {
  if (typeof body !== "object" || body === null || !("type" in body)) {
    return null;
  }
  const type = body.type;
  if (typeof type !== "string" || !type.startsWith(PROBLEM_TYPE_PREFIX)) {
    return null;
  }
  return type.slice(PROBLEM_TYPE_PREFIX.length) || null;
}

function retryAfterFrom(response: Response): number | null {
  const raw = response.headers.get("retry-after");
  return raw !== null && /^\d+$/.test(raw) ? Number(raw) : null;
}

/** Reads the problem fields from a failed response. A body that is not JSON yields a null code. */
export async function readProblem(response: Response): Promise<ProblemDetails> {
  let code: string | null = null;
  try {
    code = codeFromProblem(await response.json());
  } catch {
    code = null;
  }
  return { code, retryAfterSeconds: retryAfterFrom(response) };
}

export async function sendRequest(
  request: ApiRequest,
  fetchImpl: FetchLike = fetch,
): Promise<Response> {
  const response = await fetchImpl(API_BASE_PATH + request.path, buildInit(request));
  if (!request.okStatuses.includes(response.status)) {
    throw new ApiError(response.status, request.path, await readProblem(response));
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
