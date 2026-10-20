const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };
const PROBLEM_HEADERS = { "content-type": "application/problem+json; charset=utf-8" };

export function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

export function problemResponse(body: unknown, status: number, headers: Readonly<Record<string, string>> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, ...PROBLEM_HEADERS } });
}

export function emptyResponse(status: number): Response {
  return new Response(null, { status });
}
