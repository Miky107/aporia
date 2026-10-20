import { jwtVerify } from "jose";
import { describe, expect, it } from "vitest";

import { DEV_JWT_SECRET } from "../config.js";
import { createTokenVerifier } from "../infrastructure/auth/token-verifier.js";
import { TEST_AUDIENCE, TEST_ISSUER, TEST_TENANT_CLAIM, TEST_USER_ID } from "../test-support/tokens.js";
import { mintDevToken, parseMintArgs, runMintDevToken } from "./mint-dev-token.js";

function verifierFor(secret: string) {
  return createTokenVerifier({
    audience: TEST_AUDIENCE,
    issuer: TEST_ISSUER,
    tenantClaim: TEST_TENANT_CLAIM,
    secret,
  });
}

async function runCapturing(argv: readonly string[], env: Record<string, string | undefined> = {}): Promise<string> {
  let output = "";
  await runMintDevToken(argv, env, (text) => {
    output += text;
  });
  return output;
}

describe("parseMintArgs", () => {
  it("defaults to the test learner with no tenant and an 8h lifetime", () => {
    expect(parseMintArgs([])).toEqual({ subject: TEST_USER_ID, tenant: undefined, ttl: "8h" });
  });

  it("reads --sub, --tenant and --ttl", () => {
    expect(parseMintArgs(["--sub", "learner-7", "--tenant", "acme", "--ttl", "30m"])).toEqual({
      subject: "learner-7",
      tenant: "acme",
      ttl: "30m",
    });
  });

  it("returns help for -h", () => {
    expect(parseMintArgs(["-h"])).toBe("help");
  });

  it("rejects unknown flags", () => {
    expect(() => parseMintArgs(["--bogus"])).toThrow();
  });
});

describe("mintDevToken", () => {
  it("signs with the development secret when APORIA_JWT_SECRET is unset", async () => {
    const token = await mintDevToken({ subject: "learner-3", tenant: "acme", ttl: "1h" }, {});
    const identity = await verifierFor(DEV_JWT_SECRET).verify(token);
    expect(identity).toEqual({ userId: "learner-3", tenant: "acme" });
  });

  it("signs with APORIA_JWT_SECRET when set", async () => {
    const secret = "a-custom-local-secret-0123456789abcdef";
    const token = await mintDevToken({ subject: TEST_USER_ID, tenant: undefined, ttl: "1h" }, { APORIA_JWT_SECRET: secret });
    await expect(verifierFor(secret).verify(token)).resolves.toMatchObject({ userId: TEST_USER_ID });
    await expect(verifierFor(DEV_JWT_SECRET).verify(token)).rejects.toThrow();
  });

  it("falls back to the development secret when APORIA_JWT_SECRET is blank", async () => {
    const token = await mintDevToken({ subject: TEST_USER_ID, tenant: undefined, ttl: "1h" }, { APORIA_JWT_SECRET: "  " });
    await expect(verifierFor(DEV_JWT_SECRET).verify(token)).resolves.toMatchObject({ userId: TEST_USER_ID });
  });

  it("follows APORIA_JWT_AUDIENCE and APORIA_JWT_ISSUER when set", async () => {
    const token = await mintDevToken(
      { subject: TEST_USER_ID, tenant: undefined, ttl: "1h" },
      { APORIA_JWT_AUDIENCE: "other-aud", APORIA_JWT_ISSUER: "other-iss" },
    );
    const { payload } = await jwtVerify(token, new TextEncoder().encode(DEV_JWT_SECRET), {
      audience: "other-aud",
      issuer: "other-iss",
    });
    expect(payload.sub).toBe(TEST_USER_ID);
  });
});

describe("runMintDevToken", () => {
  it("writes one token line that the api verifier accepts", async () => {
    const output = await runCapturing(["--sub", "learner-9", "--tenant", "acme"]);
    expect(output.endsWith("\n")).toBe(true);
    const token = output.trim();
    expect(token.split(".")).toHaveLength(3);
    await expect(verifierFor(DEV_JWT_SECRET).verify(token)).resolves.toEqual({ userId: "learner-9", tenant: "acme" });
  });

  it("writes the usage text for --help", async () => {
    expect(await runCapturing(["--help"])).toContain("Usage: mint-dev-token");
  });

  it("refuses to run when NODE_ENV=production", async () => {
    await expect(runCapturing([], { NODE_ENV: "production" })).rejects.toThrow(/NODE_ENV=production/u);
  });
});
