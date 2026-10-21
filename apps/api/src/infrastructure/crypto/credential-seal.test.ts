import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { ProviderCredential } from "../../ports/credential-vault.js";
import {
  credentialAad,
  openCredentialEnvelope,
  openCredentialRecord,
  sealCredential,
} from "./credential-seal.js";
import { openEnvelope, sealEnvelope } from "./envelope.js";
import type { Keyring } from "./keyring.js";

const keyring: Keyring = { activeKeyId: "k1", keys: new Map([["k1", randomBytes(32)]]) };
const OWNER = "7f0c2a52-0000-4000-8000-000000000001";
const credential: ProviderCredential = {
  provider: "openai",
  apiKey: "sk-test-credential-0001",
  baseUrl: "https://api.example.test/v1",
};

describe("sealCredential and openCredentialEnvelope", () => {
  it("round-trips the API key and the base URL", () => {
    const sealed = sealCredential(keyring, OWNER, credential);
    expect(openCredentialEnvelope(keyring, OWNER, "openai", sealed)).toEqual({
      ...credential,
      auth: "api_key",
    });
  });

  it("round-trips a credential without a base URL", () => {
    const bare: ProviderCredential = {
      provider: "openai",
      apiKey: "sk-test-credential-0002",
      baseUrl: undefined,
    };
    const sealed = sealCredential(keyring, OWNER, bare);
    expect(openCredentialEnvelope(keyring, OWNER, "openai", sealed).baseUrl).toBeUndefined();
  });

  it("keeps the API key and the base URL out of the stored text", () => {
    const sealed = sealCredential(keyring, OWNER, credential);
    expect(sealed).not.toContain(credential.apiKey);
    expect(sealed).not.toContain("example.test");
  });

  it("fails authentication for another owner", () => {
    const sealed = sealCredential(keyring, OWNER, credential);
    const other = "7f0c2a52-0000-4000-8000-000000000002";
    expect(() => openCredentialEnvelope(keyring, other, "openai", sealed)).toThrow(
      /failed authentication/,
    );
  });

  it("fails authentication for another provider", () => {
    const sealed = sealCredential(keyring, OWNER, credential);
    expect(() => openCredentialEnvelope(keyring, OWNER, "anthropic", sealed)).toThrow(
      /failed authentication/,
    );
  });

  it("rejects a decrypted payload with the wrong shape", () => {
    const sealed = sealEnvelope(
      keyring,
      credentialAad(OWNER, "openai"),
      Buffer.from(JSON.stringify({ key: 1 })),
    );
    expect(() => openCredentialEnvelope(keyring, OWNER, "openai", sealed)).toThrow(
      /unexpected shape/,
    );
  });

  it("rejects a decrypted payload that is not JSON", () => {
    const sealed = sealEnvelope(keyring, credentialAad(OWNER, "openai"), Buffer.from("not json"));
    expect(() => openCredentialEnvelope(keyring, OWNER, "openai", sealed)).toThrow(
      /unexpected shape/,
    );
  });
});

describe("credentialAad", () => {
  it("separates owner and provider unambiguously", () => {
    expect(credentialAad("a:b", "c").equals(credentialAad("a", "b:c"))).toBe(false);
  });
});

describe("openCredentialRecord", () => {
  it("round-trips the auth method, the status and the model picks", () => {
    const sealed = sealCredential(
      keyring,
      OWNER,
      { ...credential, auth: "oauth_pkce" },
      { status: "ok", models: { advanced: "anthropic/claude-opus" } },
    );
    expect(openCredentialRecord(keyring, OWNER, "openai", sealed)).toEqual({
      credential: { ...credential, auth: "oauth_pkce" },
      meta: { status: "ok", models: { advanced: "anthropic/claude-opus" } },
    });
  });

  it("gives an envelope written before the settings existed the defaults", () => {
    const legacy = sealEnvelope(
      keyring,
      credentialAad(OWNER, "openai"),
      Buffer.from(JSON.stringify({ apiKey: "sk-legacy", baseUrl: null })),
    );
    expect(openCredentialRecord(keyring, OWNER, "openai", legacy)).toEqual({
      credential: {
        provider: "openai",
        apiKey: "sk-legacy",
        baseUrl: undefined,
        auth: "api_key",
      },
      meta: { status: "untested", models: {} },
    });
  });
});

describe("legacy connection payloads", () => {
  const sealLegacy = (payload: Record<string, unknown>): string =>
    sealEnvelope(
      keyring,
      credentialAad(OWNER, "openai"),
      Buffer.from(JSON.stringify({ apiKey: "sk-legacy-0001", baseUrl: null, ...payload })),
    );
  const authOfLegacy = (payload: Record<string, unknown>) =>
    openCredentialRecord(keyring, OWNER, "openai", sealLegacy(payload)).credential.auth;

  it("reads a connection of api_key as the api_key auth method", () => {
    expect(authOfLegacy({ connection: "api_key" })).toBe("api_key");
  });

  it("reads a connection of oauth_openrouter as the oauth_pkce auth method", () => {
    expect(authOfLegacy({ connection: "oauth_openrouter" })).toBe("oauth_pkce");
  });

  it("prefers auth to a connection that is still present", () => {
    expect(authOfLegacy({ auth: { method: "none" }, connection: "oauth_openrouter" })).toBe("none");
  });

  it("writes auth and drops connection when the credential is sealed again", () => {
    const opened = openCredentialRecord(
      keyring,
      OWNER,
      "openai",
      sealLegacy({ connection: "oauth_openrouter" }),
    );
    const resealed = sealCredential(keyring, OWNER, opened.credential, opened.meta);
    const payload = JSON.parse(
      openEnvelope(keyring, credentialAad(OWNER, "openai"), resealed).toString("utf8"),
    ) as Record<string, unknown>;
    expect(payload).toMatchObject({ auth: { method: "oauth_pkce" } });
    expect(payload).not.toHaveProperty("connection");
  });

  it("rejects an auth method the registry does not know", () => {
    expect(() => authOfLegacy({ auth: { method: "magic" } })).toThrow(/unexpected shape/);
  });
});
