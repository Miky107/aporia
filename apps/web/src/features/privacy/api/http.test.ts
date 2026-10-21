import { describe, expect, it } from "vitest";

import { jsonResponse } from "../../../test/fakes";
import { ApiError } from "../../session/api/http";
import type { FetchLike } from "../../session/api/http";
import { PrivacyApiError, requestJson } from "./http";

const PATH = "/me/consents";

function problemResponse(status: number, code: string, title: string): Response {
  return jsonResponse(status, {
    type: `https://aporia.dev/problems/${code}`,
    title,
    status,
    detail: `${title} for this account`,
  });
}

describe("error mapping", () => {
  it.each([
    [401, "unauthorized", "Sign in required"],
    [404, "not-found", "Export not found"],
    [409, "conflict", "Erasure already settled"],
    [410, "gone", "Download no longer available"],
  ])(
    "maps a %i problem to a PrivacyApiError that keeps status, code, title and detail",
    async (status, code, title) => {
      const fetchImpl: FetchLike = () => Promise.resolve(problemResponse(status, code, title));
      const failure = requestJson({ method: "GET", path: PATH }, fetchImpl);
      await expect(failure).rejects.toBeInstanceOf(PrivacyApiError);
      await expect(failure).rejects.toBeInstanceOf(ApiError);
      await expect(failure).rejects.toMatchObject({
        status,
        code,
        title,
        detail: `${title} for this account`,
      });
    },
  );

  it("names only the operation path in the message, never the body", async () => {
    const fetchImpl: FetchLike = () =>
      Promise.resolve(problemResponse(401, "unauthorized", "secret title"));
    const failure = await requestJson({ method: "GET", path: PATH }, fetchImpl).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(PrivacyApiError);
    expect((failure as Error).message).toBe(`API request to ${PATH} failed with status 401`);
  });

  it("leaves code, title and detail null when the error body is not a problem", async () => {
    const fetchImpl: FetchLike = () =>
      Promise.resolve(new Response("<html>gateway</html>", { status: 502 }));
    await expect(requestJson({ method: "GET", path: PATH }, fetchImpl)).rejects.toMatchObject({
      status: 502,
      code: null,
      title: null,
      detail: null,
    });
  });
});

describe("request shape", () => {
  it("sends the session cookie and a JSON content type only when there is a body", async () => {
    const seen: RequestInit[] = [];
    const fetchImpl: FetchLike = (_url, init) => {
      seen.push(init ?? {});
      return Promise.resolve(jsonResponse(200, { ok: true }));
    };
    await requestJson({ method: "PUT", path: PATH, body: { granted: true } }, fetchImpl);
    await requestJson({ method: "GET", path: PATH }, fetchImpl);
    expect(seen[0]).toMatchObject({
      method: "PUT",
      credentials: "include",
      body: '{"granted":true}',
    });
    expect(seen[0]?.headers).toEqual({
      accept: "application/json",
      "content-type": "application/json",
    });
    expect(seen[1]).toMatchObject({ method: "GET", credentials: "include" });
    expect(seen[1]?.headers).toEqual({ accept: "application/json" });
    expect(seen[1]).not.toHaveProperty("body");
  });
});
