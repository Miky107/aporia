import type { z } from "zod";

import { apiFetch } from "../../session/api/apiRuntime";
import { ApiError, readProblem } from "../../session/api/http";
import type { FetchLike, ProblemDetails } from "../../session/api/http";

/**
 * A non-2xx answer from a curriculum route. Callers branch on `status`: 401 (not signed in), 404 (no such thread,
 * version or curriculum yet). The message names the operation path only; response bodies and query strings are never copied into it.
 */
export class CurriculumApiError extends ApiError {
  constructor(status: number, path: string, problem: ProblemDetails) {
    super(status, path, problem);
    this.name = "CurriculumApiError";
  }
}

export interface CurriculumRequest {
  readonly method: "GET" | "POST" | "DELETE";
  /** Path relative to the API base, without the query string. */
  readonly path: string;
  readonly query?: URLSearchParams;
  /** JSON body; absent means no body and no content-type. */
  readonly body?: unknown;
}

function urlFor(request: CurriculumRequest): string {
  const search = request.query?.toString() ?? "";
  return search === "" ? request.path : `${request.path}?${search}`;
}

/** Credentials are added by apiFetch: the session cookie in hosted mode, the loopback bearer on the desktop. */
function buildInit(request: CurriculumRequest): RequestInit {
  if (request.body === undefined) {
    return {
      method: request.method,
      headers: { accept: "application/json" },
    };
  }
  return {
    method: request.method,
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(request.body),
  };
}

/** Sends one request and throws CurriculumApiError for any non-2xx status. */
async function sendCurriculumRequest(
  request: CurriculumRequest,
  fetchImpl: FetchLike = fetch,
): Promise<Response> {
  const response = await apiFetch(fetchImpl, urlFor(request), buildInit(request));
  if (!response.ok) {
    throw new CurriculumApiError(response.status, request.path, await readProblem(response));
  }
  return response;
}

/** Sends one request and validates the 2xx JSON body against the generated contract schema. */
export async function requestJson<S extends z.ZodType>(
  request: CurriculumRequest,
  schema: S,
  fetchImpl?: FetchLike,
): Promise<z.output<S>> {
  const response = await sendCurriculumRequest(request, fetchImpl);
  const data: unknown = await response.json();
  return schema.parse(data);
}
