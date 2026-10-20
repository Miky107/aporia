import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type JWK } from "jose";
import { describe, expect, it } from "vitest";
import { DEV_JWT_SECRET } from "../../config.js";
import { mintToken, TEST_AUDIENCE, TEST_ISSUER, TEST_TENANT_CLAIM } from "../../test-support/tokens.js";
import { createTokenVerifier } from "./token-verifier.js";

const base = { audience: TEST_AUDIENCE, issuer: TEST_ISSUER, tenantClaim: TEST_TENANT_CLAIM };
const hs = () => createTokenVerifier({ ...base, secret: DEV_JWT_SECRET });

describe("createTokenVerifier (HS256)", () => {
  it("accepts a valid token", async () => {
    await expect(hs().verify(await mintToken())).resolves.toEqual({ userId: "learner-1", tenant: undefined });
  });

  it("extracts the tenant claim", async () => {
    const identity = await hs().verify(await mintToken({ tenant: "acme" }));
    expect(identity.tenant).toBe("acme");
  });

  it.each([
    ["expired", { expiresIn: "-1h" }],
    ["wrong audience", { aud: "other" }],
    ["wrong issuer", { iss: "other" }],
    ["wrong signature", { secret: "another-secret-another-secret-123456" }],
  ])("rejects a token with %s", async (_label, overrides) => {
    await expect(hs().verify(await mintToken(overrides))).rejects.toThrow();
  });

  it("rejects a token without sub", async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setAudience(TEST_AUDIENCE)
      .setIssuer(TEST_ISSUER)
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(DEV_JWT_SECRET));
    await expect(hs().verify(token)).rejects.toThrow("subject");
  });

  it("rejects garbage", async () => {
    await expect(hs().verify("not-a-jwt")).rejects.toThrow();
  });

  it("refuses construction without any key material", () => {
    expect(() => createTokenVerifier(base)).toThrow();
  });
});

describe("createTokenVerifier (RS256 key set)", () => {
  async function signWith(privateKey: CryptoKey): Promise<string> {
    return new SignJWT({})
      .setProtectedHeader({ alg: "RS256", kid: "k1" })
      .setSubject("learner-9")
      .setAudience(TEST_AUDIENCE)
      .setIssuer(TEST_ISSUER)
      .setExpirationTime("1h")
      .sign(privateKey);
  }

  async function verifierFor(publicKey: CryptoKey) {
    const jwk: JWK = { ...(await exportJWK(publicKey)), kid: "k1", alg: "RS256", use: "sig" };
    return createTokenVerifier({ ...base, keys: createLocalJWKSet({ keys: [jwk] }) });
  }

  it("accepts a token signed by the published key and rejects a foreign key", async () => {
    const trusted = await generateKeyPair("RS256");
    const foreign = await generateKeyPair("RS256");
    const verifier = await verifierFor(trusted.publicKey);
    await expect(verifier.verify(await signWith(trusted.privateKey))).resolves.toMatchObject({ userId: "learner-9" });
    await expect(verifier.verify(await signWith(foreign.privateKey))).rejects.toThrow();
  });
});
