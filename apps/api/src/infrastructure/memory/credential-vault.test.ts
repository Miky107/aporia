import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Keyring } from "../crypto/keyring.js";
import { createMemoryCredentialVault } from "./credential-vault.js";

const keyring: Keyring = { activeKeyId: "k1", keys: new Map([["k1", randomBytes(32)]]) };

describe("memory credential vault", () => {
  it("round-trips a credential for its owner and provider", async () => {
    const vault = createMemoryCredentialVault(keyring);
    await vault.put("owner-1", {
      provider: "openai",
      apiKey: "sk-test-memory-0001",
      baseUrl: undefined,
    });
    expect(vault.has("owner-1", "openai")).toBe(true);
    expect(vault.open("owner-1", "openai")).toEqual({
      provider: "openai",
      apiKey: "sk-test-memory-0001",
      baseUrl: undefined,
    });
  });

  it("reports nothing for an unknown owner or provider", () => {
    const vault = createMemoryCredentialVault(keyring);
    expect(vault.has("owner-1", "openai")).toBe(false);
    expect(vault.open("owner-1", "openai")).toBeUndefined();
  });
});
