import type { FetchLike } from "../features/session/api/http";

export interface RecordedCall {
  readonly url: string;
  readonly method: string;
  readonly body: unknown;
}

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function bodyOf(init: RequestInit | undefined): unknown {
  if (typeof init?.body !== "string") {
    return undefined;
  }
  return JSON.parse(init.body) as unknown;
}

/** A fetch stub that records each call and answers every call with `response`. */
export function recordingFetch(response: Response): {
  readonly fetchImpl: FetchLike;
  readonly calls: RecordedCall[];
} {
  const calls: RecordedCall[] = [];
  const fetchImpl: FetchLike = (url, init) => {
    calls.push({ url, method: init?.method ?? "GET", body: bodyOf(init) });
    return Promise.resolve(response);
  };
  return { fetchImpl, calls };
}
