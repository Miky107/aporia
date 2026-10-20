import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { DEV_JWT_SECRET } from "../../config.js";
import { createTokenVerifier } from "../../infrastructure/auth/token-verifier.js";
import { mintToken, TEST_AUDIENCE, TEST_ISSUER, TEST_TENANT_CLAIM } from "../../test-support/tokens.js";
import type { AppEnv } from "../env.js";
import { bearerAuth, extractBearerToken } from "./auth.js";
import { registerErrorHandling } from "./errors.js";

function buildApp(): Hono<AppEnv> {
  const verifier = createTokenVerifier({
    audience: TEST_AUDIENCE,
    issuer: TEST_ISSUER,
    tenantClaim: TEST_TENANT_CLAIM,
    secret: DEV_JWT_SECRET,
  });
  const app = new Hono<AppEnv>();
  registerErrorHandling(app, { debug() {}, info() {}, warn() {}, error() {} });
  app.use("*", bearerAuth(verifier));
  app.get("/me", (c) => c.json({ userId: c.get("userId"), tenant: c.get("tenant") ?? null }));
  return app;
}

async function expectUnauthorized(res: Response): Promise<void> {
  expect(res.status).toBe(401);
  expect(res.headers.get("www-authenticate")).toBe('Bearer realm="aporia"');
  expect(res.headers.get("content-type")).toContain("application/problem+json");
  const body = (await res.json()) as { type: string; detail: string };
  expect(body.type).toMatch(/\/unauthorized$/u);
  expect(body.detail).not.toMatch(/jwt|jws|claim|signature/iu);
}

describe("bearerAuth", () => {
  it("sets userId and tenant for a valid token", async () => {
    const token = await mintToken({ sub: "learner-7", tenant: "acme" });
    const res = await buildApp().request("/me", { headers: { authorization: `Bearer ${token}` } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId: "learner-7", tenant: "acme" });
  });

  it.each([
    ["no header", undefined],
    ["a non-bearer scheme", "Basic dXNlcjpwYXNz"],
    ["a bearer prefix without token", "Bearer "],
  ])("rejects %s", async (_label, authorization) => {
    const headers = authorization === undefined ? {} : { authorization };
    await expectUnauthorized(await buildApp().request("/me", { headers }));
  });

  it.each([
    ["expired", { expiresIn: "-1h" }],
    ["wrong audience", { aud: "x" }],
    ["wrong issuer", { iss: "x" }],
    ["wrong signature", { secret: "another-secret-another-secret-123456" }],
  ])("rejects a token with %s", async (_label, overrides) => {
    const token = await mintToken(overrides);
    await expectUnauthorized(await buildApp().request("/me", { headers: { authorization: `Bearer ${token}` } }));
  });
});

describe("bearerAuth access_token query parameter", () => {
  it("accepts a valid token passed as access_token", async () => {
    const token = await mintToken({ sub: "learner-9", tenant: "acme" });
    const res = await buildApp().request(`/me?access_token=${encodeURIComponent(token)}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId: "learner-9", tenant: "acme" });
  });

  it("keeps other query parameters intact alongside access_token", async () => {
    const token = await mintToken();
    const res = await buildApp().request(`/me?lastSeq=4&access_token=${token}`);
    expect(res.status).toBe(200);
  });

  it("uses the header when both header and query carry a valid token", async () => {
    const headerToken = await mintToken({ sub: "from-header" });
    const queryToken = await mintToken({ sub: "from-query" });
    const res = await buildApp().request(`/me?access_token=${queryToken}`, {
      headers: { authorization: `Bearer ${headerToken}` },
    });
    expect(await res.json()).toEqual({ userId: "from-header", tenant: null });
  });

  it("does not fall back to the query when the header is present but malformed", async () => {
    const token = await mintToken();
    await expectUnauthorized(
      await buildApp().request(`/me?access_token=${token}`, { headers: { authorization: "Basic dXNlcjpwYXNz" } }),
    );
  });

  it("does not fall back to the query when the header carries an invalid token", async () => {
    const token = await mintToken();
    await expectUnauthorized(
      await buildApp().request(`/me?access_token=${token}`, { headers: { authorization: "Bearer not-a-jwt" } }),
    );
  });

  it.each([
    ["an empty access_token", "/me?access_token="],
    ["no access_token parameter", "/me?other=1"],
  ])("rejects a request with %s", async (_label, path) => {
    await expectUnauthorized(await buildApp().request(path));
  });

  it("rejects an invalid token passed as access_token", async () => {
    const token = await mintToken({ expiresIn: "-1h" });
    await expectUnauthorized(await buildApp().request(`/me?access_token=${token}`));
  });
});

describe("extractBearerToken", () => {
  it("reads the token from a well-formed Authorization header", () => {
    expect(extractBearerToken({ authorization: "Bearer abc.def", accessToken: undefined })).toBe("abc.def");
  });

  it("is case-insensitive on the scheme", () => {
    expect(extractBearerToken({ authorization: "bearer abc", accessToken: undefined })).toBe("abc");
  });

  it("falls back to the access token when no header is present", () => {
    expect(extractBearerToken({ authorization: undefined, accessToken: "q-token" })).toBe("q-token");
  });

  it("prefers the header over the access token", () => {
    expect(extractBearerToken({ authorization: "Bearer h-token", accessToken: "q-token" })).toBe("h-token");
  });

  it.each([
    ["a malformed header with a query token", { authorization: "Bearer a b", accessToken: "q-token" }],
    ["an empty header", { authorization: "", accessToken: undefined }],
    ["neither source", { authorization: undefined, accessToken: undefined }],
    ["an empty access token", { authorization: undefined, accessToken: "" }],
  ])("returns undefined for %s", (_label, sources) => {
    expect(extractBearerToken(sources)).toBeUndefined();
  });
});
