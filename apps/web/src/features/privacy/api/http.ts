import { API_BASE_PATH, ApiError, readProblem } from "../../session/api/http";
import type { FetchLike, ProblemDetails } from "../../session/api/http";

/** RFC 9457 problem fields: the machine code plus the human `title` and `detail`. */
export interface PrivacyProblem extends ProblemDetails {
  readonly title: string | null;
  readonly detail: string | null;
}

/**
 * A non-2xx answer from a privacy route. Callers branch on `status`: 401 (not signed in),
 * 404 (unknown id), 409 (state conflict), 410 (gone, such as an export download that is no longer available).
 * The message names the operation path only; response bodies and query strings are never copied into it.
 */
export class PrivacyApiError extends ApiError {
  readonly title: string | null;
  readonly detail: string | null;

  constructor(status: number, path: string, problem: PrivacyProblem) {
    super(status, path, problem);
    this.name = "PrivacyApiError";
    this.title = problem.title;
    this.detail = problem.detail;
  }
}

export interface PrivacyRequest {
  readonly method: "GET" | "POST" | "PUT";
  /** Path relative to API_BASE_PATH, without the query string. */
  readonly path: string;
  readonly query?: URLSearchParams;
  readonly body?: unknown;
  /** Defaults to application/json. */
  readonly accept?: string;
}

/** One keyset page request: the opaque cursor from the previous page and the page size, both optional. */
export interface KeysetPage {
  readonly cursor?: string;
  readonly limit?: number;
}

/** The page fields as a query string; omitted fields stay out so the server applies its defaults. */
export function pageQuery(page: KeysetPage): URLSearchParams {
  const query = new URLSearchParams();
  if (page.limit !== undefined) {
    query.set("limit", String(page.limit));
  }
  if (page.cursor !== undefined) {
    query.set("cursor", page.cursor);
  }
  return query;
}

const NO_FIELDS = { title: null, detail: null };

async function readTextFields(
  response: Response,
): Promise<Pick<PrivacyProblem, "title" | "detail">> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return NO_FIELDS;
  }
  if (typeof body !== "object" || body === null) {
    return NO_FIELDS;
  }
  return { title: stringField(body, "title"), detail: stringField(body, "detail") };
}

function stringField(body: object, key: "title" | "detail"): string | null {
  const value: unknown = Reflect.get(body, key);
  return typeof value === "string" ? value : null;
}

/** Reads the problem fields from a failed response. The session parser reads a clone for code and Retry-After; title and detail are read from the original. */
export async function readPrivacyProblem(response: Response): Promise<PrivacyProblem> {
  const base = await readProblem(response.clone());
  const text = await readTextFields(response);
  return { ...base, ...text };
}

function urlFor(request: PrivacyRequest): string {
  const search = request.query?.toString() ?? "";
  const url = API_BASE_PATH + request.path;
  return search === "" ? url : `${url}?${search}`;
}

/** Every request carries the session cookie; the browser never reads or sends a token. */
function buildInit(request: PrivacyRequest): RequestInit {
  const accept = request.accept ?? "application/json";
  if (request.body === undefined) {
    return { method: request.method, credentials: "include", headers: { accept } };
  }
  return {
    method: request.method,
    credentials: "include",
    headers: { accept, "content-type": "application/json" },
    body: JSON.stringify(request.body),
  };
}

/** Sends one request and throws PrivacyApiError for any non-2xx status. */
export async function sendPrivacyRequest(
  request: PrivacyRequest,
  fetchImpl: FetchLike = fetch,
): Promise<Response> {
  const response = await fetchImpl(urlFor(request), buildInit(request));
  if (!response.ok) {
    throw new PrivacyApiError(response.status, request.path, await readPrivacyProblem(response));
  }
  return response;
}

/**
 * Parses a 2xx JSON body as T. The privacy contract has no runtime (zod) schema in packages/core,
 * so T is the generated type and the body is trusted to match it; the server owns that contract.
 */
export async function requestJson<T>(request: PrivacyRequest, fetchImpl?: FetchLike): Promise<T> {
  const response = await sendPrivacyRequest(request, fetchImpl);
  const data: unknown = await response.json();
  return data as T;
}

/** Returns a 2xx body as a Blob (the export ZIP). */
export async function requestBlob(request: PrivacyRequest, fetchImpl?: FetchLike): Promise<Blob> {
  const response = await sendPrivacyRequest(request, fetchImpl);
  return response.blob();
}
