import { describe, expect, it } from "vitest";
import { z } from "zod";

import { jsonResponse, recordingFetch } from "../../../test/fakes";
import { ApiError, API_BASE_PATH, requestJson, sendRequest } from "./http";
import type { FetchLike } from "./http";

describe("sendRequest", () => {
  it("prefixes the API base path and sends the body as JSON", async () => {
    const { fetchImpl, calls } = recordingFetch(new Response(null, { status: 202 }));
    await sendRequest(
      { method: "POST", path: "/x", body: { a: 1 }, okStatuses: [202] },
      fetchImpl,
    );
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
});

describe("requestJson", () => {
  const schema = z.object({ id: z.string() });

  it("returns the validated JSON body", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(200, { id: "abc" }));
    const data = await requestJson({ method: "GET", path: "/w", okStatuses: [200] }, schema, fetchImpl);
    expect(data).toEqual({ id: "abc" });
  });

  it("rejects a body that does not match the schema", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(200, { id: 7 }));
    const attempt = requestJson({ method: "GET", path: "/w", okStatuses: [200] }, schema, fetchImpl);
    await expect(attempt).rejects.toThrow(z.ZodError);
  });
});

describe("sendRequest authorization", () => {
  it("sends the bearer token on the request headers", async () => {
    const seen: RequestInit[] = [];
    const fetchImpl: FetchLike = (_url, init) => {
      seen.push(init ?? {});
      return Promise.resolve(new Response(null, { status: 200 }));
    };
    await sendRequest({ method: "GET", path: "/q", okStatuses: [200] }, fetchImpl, "tok-1");
    expect(new Headers(seen[0]?.headers).get("authorization")).toBe("Bearer tok-1");
    expect(new Headers(seen[0]?.headers).get("accept")).toBe("application/json");
  });

  it("keeps the content type and the JSON body alongside the token", async () => {
    const seen: RequestInit[] = [];
    const fetchImpl: FetchLike = (_url, init) => {
      seen.push(init ?? {});
      return Promise.resolve(new Response(null, { status: 202 }));
    };
    await sendRequest({ method: "POST", path: "/p", body: { a: 1 }, okStatuses: [202] }, fetchImpl, "tok-2");
    const headers = new Headers(seen[0]?.headers);
    expect(headers.get("authorization")).toBe("Bearer tok-2");
    expect(headers.get("content-type")).toBe("application/json");
    expect(seen[0]?.body).toBe('{"a":1}');
  });
});
