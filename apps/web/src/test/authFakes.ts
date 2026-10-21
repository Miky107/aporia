import { vi } from "vitest";

export const AUTH_USER = {
  id: "7d1f4c2e-9a3b-4f5e-8c6d-1a2b3c4d5e6f",
  email: "ana@example.test",
  emailVerified: true,
  createdAt: "2026-10-19T10:00:00Z",
  displayName: "Ana",
};

export const AUTH_SESSION = {
  id: "0a6e2b7c-3d4f-4a8b-9c1d-2e3f4a5b6c7d",
  createdAt: "2026-10-19T10:00:00Z",
  expiresAt: "2026-11-02T10:00:00Z",
  lastSeenAt: "2026-10-20T09:00:00Z",
  current: true,
};

export const PERSONAL_TOKEN = {
  id: "5b3c8d9e-1f2a-4b6c-8d7e-9f0a1b2c3d4e",
  name: "ci",
  scopes: ["read" as const],
  createdAt: "2026-10-19T10:00:00Z",
  expiresAt: "2027-01-17T10:00:00Z",
  lastUsedAt: null,
  revokedAt: null,
};

export interface StubCall {
  readonly method: string;
  /** The URL the client requested, including the /api/v1 prefix and any query string. */
  readonly url: string;
  readonly body: unknown;
  readonly init: RequestInit;
}

function bodyOf(init: RequestInit | undefined): unknown {
  if (typeof init?.body !== "string") {
    return undefined;
  }
  return JSON.parse(init.body) as unknown;
}

/**
 * Replaces the global fetch with `handler` and returns the live list of calls. Modules that default to
 * `fetch` (sendRequest does) pick the stub up at call time. Call vi.unstubAllGlobals() in afterEach.
 */
export function stubFetch(handler: (call: StubCall) => Response): StubCall[] {
  const calls: StubCall[] = [];
  const fake = (url: string, init?: RequestInit): Promise<Response> => {
    const call: StubCall = {
      method: init?.method ?? "GET",
      url,
      body: bodyOf(init),
      init: init ?? {},
    };
    calls.push(call);
    return Promise.resolve(handler(call));
  };
  vi.stubGlobal("fetch", fake);
  return calls;
}

/** A problem+json response as the API emits it, with an optional Retry-After header. */
export function problemResponse(status: number, code: string, retryAfter?: string): Response {
  const headers: Record<string, string> = { "content-type": "application/problem+json" };
  if (retryAfter !== undefined) {
    headers["retry-after"] = retryAfter;
  }
  const body = { type: `https://aporia.dev/problems/${code}`, title: code, status };
  return new Response(JSON.stringify(body), { status, headers });
}
