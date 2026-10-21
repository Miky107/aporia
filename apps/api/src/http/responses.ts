const JSON_CONTENT_TYPE = "application/json; charset=utf-8";
const PROBLEM_CONTENT_TYPE = "application/problem+json; charset=utf-8";

export function jsonResponse(body: unknown, status: number, headers: HeadersInit = {}): Response {
  const merged = new Headers(headers);
  merged.set("content-type", JSON_CONTENT_TYPE);
  return new Response(JSON.stringify(body), { status, headers: merged });
}

export function problemResponse(
  body: unknown,
  status: number,
  headers: HeadersInit = {},
): Response {
  const merged = new Headers(headers);
  merged.set("content-type", PROBLEM_CONTENT_TYPE);
  return new Response(JSON.stringify(body), { status, headers: merged });
}

export function emptyResponse(status: number, headers: HeadersInit = {}): Response {
  return new Response(null, { status, headers: new Headers(headers) });
}
