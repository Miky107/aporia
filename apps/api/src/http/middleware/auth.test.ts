import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { DEV_JWT_SECRET } from "../../config.js";
import { createTokenVerifier } from "../../infrastructure/auth/token-verifier.js";
import { mintToken, TEST_AUDIENCE, TEST_ISSUER, TEST_TENANT_CLAIM } from "../../test-support/tokens.js";
import type { AppEnv } from "../env.js";
import { bearerAuth } from "./auth.js";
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
