import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { ProviderCredential } from "../../ports/credential-vault.js";
import { credentialAad, openCredentialEnvelope, sealCredential } from "./credential-seal.js";
import { sealEnvelope } from "./envelope.js";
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
    expect(openCredentialEnvelope(keyring, OWNER, "openai", sealed)).toEqual(credential);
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
