import type { FetchLike } from "../features/session/api/http";

export interface SentRequest {
  readonly url: string;
  readonly method: string;
  readonly body: unknown;
  readonly credentials: RequestCredentials | undefined;
}

/**
 * A fetch stub that records the URL, method, parsed JSON body and credentials of each call, and answers every call
 * with `response`. Unlike recordingFetch in ./fakes, it keeps `credentials`, so tests can pin the session cookie mode.
 */
export function fetchSpy(response: Response): {
  readonly fetchImpl: FetchLike;
  readonly sent: SentRequest[];
} {
  const sent: SentRequest[] = [];
  const fetchImpl: FetchLike = (url, init) => {
    sent.push({
      url,
      method: init?.method ?? "GET",
      body: typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined,
      credentials: init?.credentials,
    });
    return Promise.resolve(response);
  };
  return { fetchImpl, sent };
}
