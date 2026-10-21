import { describe, expect, it } from "vitest";
import { z } from "zod";

import { jsonResponse } from "../../../test/fakes";
import { ApiError } from "../../session/api/http";
import type { FetchLike } from "../../session/api/http";
import { CurriculumApiError, requestJson } from "./http";

const PATH = "/threads/t-1/curriculum";

function problemResponse(status: number, code: string, title: string): Response {
  return jsonResponse(status, {
    type: `https://aporia.dev/problems/${code}`,
    title,
    status,
    detail: `${title} for this thread`,
  });
}

describe("error mapping", () => {
  it.each([
    [401, "unauthorized", "Sign in required"],
    [404, "not-found", "Curriculum not found"],
    [409, "conflict", "Compile already settled"],
  ])(
    "maps a %i problem to a CurriculumApiError that keeps status and code",
    async (status, code, title) => {
      const fetchImpl: FetchLike = () => Promise.resolve(problemResponse(status, code, title));
      const failure = requestJson({ method: "GET", path: PATH }, z.unknown(), fetchImpl);
      await expect(failure).rejects.toBeInstanceOf(CurriculumApiError);
      await expect(failure).rejects.toBeInstanceOf(ApiError);
      await expect(failure).rejects.toMatchObject({ name: "CurriculumApiError", status, code });
    },
  );

  it("names only the operation path in the message, never the body", async () => {
    const fetchImpl: FetchLike = () =>
      Promise.resolve(problemResponse(404, "not-found", "secret title"));
    const failure = await requestJson({ method: "GET", path: PATH }, z.unknown(), fetchImpl).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(CurriculumApiError);
    expect((failure as Error).message).toBe(`API request to ${PATH} failed with status 404`);
  });

  it("leaves code null when the error body is not a problem", async () => {
    const fetchImpl: FetchLike = () =>
      Promise.resolve(new Response("<html>gateway</html>", { status: 502 }));
    await expect(
      requestJson({ method: "GET", path: PATH }, z.unknown(), fetchImpl),
    ).rejects.toMatchObject({
      status: 502,
      code: null,
    });
  });
});

describe("request shape", () => {
  it("sends the session cookie and an accept header, and returns the parsed 2xx body", async () => {
    const seen: RequestInit[] = [];
    const fetchImpl: FetchLike = (_url, init) => {
      seen.push(init ?? {});
      return Promise.resolve(jsonResponse(200, { ok: true }));
    };
    const body = await requestJson(
      { method: "GET", path: PATH },
      z.object({ ok: z.boolean() }),
      fetchImpl,
    );
    expect(body).toEqual({ ok: true });
    expect(seen[0]).toMatchObject({
      method: "GET",
      credentials: "include",
      headers: { accept: "application/json" },
    });
    expect(seen[0]).not.toHaveProperty("body");
  });
});
