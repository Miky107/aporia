import { describe, expect, it } from "vitest";
import { z } from "zod";

import { jsonResponse, recordingFetch } from "../../../test/fakes";
import { ApiError, API_BASE_PATH, requestJson, sendRequest } from "./http";
import type { FetchLike } from "./http";

/** Captures the init of every call and answers each with the same response. */
function capturingFetch(response: () => Response): { fetchImpl: FetchLike; seen: RequestInit[] } {
  const seen: RequestInit[] = [];
  const fetchImpl: FetchLike = (_url, init) => {
    seen.push(init ?? {});
    return Promise.resolve(response());
  };
  return { fetchImpl, seen };
}

function problemResponse(status: number, code: string, retryAfter?: string): Response {
  const headers: Record<string, string> = { "content-type": "application/problem+json" };
  if (retryAfter !== undefined) {
    headers["retry-after"] = retryAfter;
  }
  const body = { type: `https://aporia.dev/problems/${code}`, title: code, status };
  return new Response(JSON.stringify(body), { status, headers });
}

describe("sendRequest", () => {
  it("prefixes the API base path and sends the body as JSON", async () => {
    const { fetchImpl, calls } = recordingFetch(new Response(null, { status: 202 }));
    await sendRequest({ method: "POST", path: "/x", body: { a: 1 }, okStatuses: [202] }, fetchImpl);
    expect(calls).toEqual([{ url: `${API_BASE_PATH}/x`, method: "POST", body: { a: 1 } }]);
  });

  it("sends no body when the request has none", async () => {
    const { fetchImpl, calls } = recordingFetch(new Response(null, { status: 200 }));
    await sendRequest({ method: "GET", path: "/y", okStatuses: [200] }, fetchImpl);
    expect(calls).toEqual([{ url: `${API_BASE_PATH}/y`, method: "GET", body: undefined }]);
  });

  it("throws ApiError with the status for a status outside okStatuses", async () => {
    const { fetchImpl } = recordingFetch(new Response(null, { status: 500 }));
    const attempt = sendRequest({ method: "GET", path: "/z", okStatuses: [200] }, fetchImpl);
    await expect(attempt).rejects.toMatchObject({ status: 500, name: "ApiError" });
  });
});

describe("ApiError", () => {
  it("names the path and status in the message", () => {
    const error = new ApiError(409, "/threads");
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe("API request to /threads failed with status 409");
  });

  it("has no code or retry delay unless a problem is supplied", () => {
    const error = new ApiError(500, "/threads");
    expect(error.code).toBeNull();
    expect(error.retryAfterSeconds).toBeNull();
  });
});

describe("requestJson", () => {
  const schema = z.object({ id: z.string() });

  it("returns the validated JSON body", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(200, { id: "abc" }));
    const data = await requestJson(
      { method: "GET", path: "/w", okStatuses: [200] },
      schema,
      fetchImpl,
    );
    expect(data).toEqual({ id: "abc" });
  });

  it("rejects a body that does not match the schema", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(200, { id: 7 }));
    const attempt = requestJson(
      { method: "GET", path: "/w", okStatuses: [200] },
      schema,
      fetchImpl,
    );
    await expect(attempt).rejects.toThrow(z.ZodError);
  });
});

describe("sendRequest credentials", () => {
  it("includes cookies on every request and never sets an Authorization header", async () => {
    const { fetchImpl, seen } = capturingFetch(() => new Response(null, { status: 200 }));
    await sendRequest({ method: "GET", path: "/q", okStatuses: [200] }, fetchImpl);
    await sendRequest({ method: "DELETE", path: "/q", okStatuses: [200] }, fetchImpl);

    expect(seen.map((init) => init.credentials)).toEqual(["include", "include"]);
    for (const init of seen) {
      expect(new Headers(init.headers).has("authorization")).toBe(false);
    }
    expect(new Headers(seen[0]?.headers).get("accept")).toBe("application/json");
  });

  it("keeps the content type and the JSON body alongside the credentials", async () => {
    const { fetchImpl, seen } = capturingFetch(() => new Response(null, { status: 202 }));
    await sendRequest({ method: "POST", path: "/p", body: { a: 1 }, okStatuses: [202] }, fetchImpl);
    const headers = new Headers(seen[0]?.headers);
    expect(seen[0]?.credentials).toBe("include");
    expect(headers.get("content-type")).toBe("application/json");
    expect(seen[0]?.body).toBe('{"a":1}');
  });
});

describe("sendRequest failures", () => {
  it("exposes the problem code and Retry-After seconds on ApiError", async () => {
    const { fetchImpl } = capturingFetch(() => problemResponse(429, "rate-limited", "30"));
    const attempt = sendRequest(
      { method: "POST", path: "/auth/login", okStatuses: [200] },
      fetchImpl,
    );
    await expect(attempt).rejects.toMatchObject({
      status: 429,
      code: "rate-limited",
      retryAfterSeconds: 30,
    });
  });

  it("reads the code from a problem without Retry-After", async () => {
    const { fetchImpl } = capturingFetch(() => problemResponse(401, "unauthorized"));
    const attempt = sendRequest({ method: "GET", path: "/auth/me", okStatuses: [200] }, fetchImpl);
    await expect(attempt).rejects.toMatchObject({ code: "unauthorized", retryAfterSeconds: null });
  });

  it("ignores a Retry-After that is not a number of seconds", async () => {
    const { fetchImpl } = capturingFetch(() => problemResponse(429, "rate-limited", "Wed, 21 Oct"));
    const attempt = sendRequest({ method: "GET", path: "/x", okStatuses: [200] }, fetchImpl);
    await expect(attempt).rejects.toMatchObject({ retryAfterSeconds: null });
  });

  it("leaves the code null when the failure body is not JSON", async () => {
    const { fetchImpl } = capturingFetch(
      () => new Response("<html>bad gateway</html>", { status: 502 }),
    );
    const attempt = sendRequest({ method: "GET", path: "/x", okStatuses: [200] }, fetchImpl);
    await expect(attempt).rejects.toMatchObject({ status: 502, code: null });
  });

  it("leaves the code null when the JSON is not a problem of this API", async () => {
    const { fetchImpl } = capturingFetch(() => jsonResponse(500, { error: "boom" }));
    const attempt = sendRequest({ method: "GET", path: "/x", okStatuses: [200] }, fetchImpl);
    await expect(attempt).rejects.toMatchObject({ status: 500, code: null });
  });
});
