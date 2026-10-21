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
      auth: "api_key",
    });
  });

  it("reports nothing for an unknown owner or provider", () => {
    const vault = createMemoryCredentialVault(keyring);
    expect(vault.has("owner-1", "openai")).toBe(false);
    expect(vault.open("owner-1", "openai")).toBeUndefined();
  });
});

describe("memory credential vault settings", () => {
  const at = new Date("2026-10-21T10:00:00.000Z");
  const key = { provider: "openrouter", apiKey: "sk-or-test-0001", baseUrl: undefined };

  it("lists a new credential as an untested api_key with no model picks", async () => {
    const vault = createMemoryCredentialVault(keyring, () => at);
    await vault.put("owner-1", key);
    const [stored] = await vault.list("owner-1");
    expect(stored).toMatchObject({
      provider: "openrouter",
      auth: "api_key",
      status: "untested",
      models: {},
      createdAt: at,
      validatedAt: undefined,
    });
    expect(await vault.list("owner-2")).toEqual([]);
  });

  it("keeps the model picks when the key is replaced and resets the status", async () => {
    const vault = createMemoryCredentialVault(keyring, () => at);
    await vault.put("owner-1", key);
    await vault.update("owner-1", "openrouter", {
      status: "ok",
      validatedAt: at,
      models: { economy: "openai/gpt-5-mini" },
    });
    await vault.put("owner-1", {
      ...key,
      apiKey: "sk-or-test-0002",
      auth: "oauth_pkce",
    });
    const [stored] = await vault.list("owner-1");
    expect(stored).toMatchObject({
      apiKey: "sk-or-test-0002",
      auth: "oauth_pkce",
      status: "untested",
      validatedAt: undefined,
      models: { economy: "openai/gpt-5-mini" },
    });
  });

  it("updates and removes only credentials that exist", async () => {
    const vault = createMemoryCredentialVault(keyring);
    expect(await vault.update("owner-1", "openai", { status: "ok" })).toBe(false);
    expect(await vault.remove("owner-1", "openai")).toBe(false);
    await vault.put("owner-1", { provider: "openai", apiKey: "sk-1", baseUrl: undefined });
    expect(await vault.update("owner-1", "openai", { status: "auth_error" })).toBe(true);
    expect((await vault.list("owner-1"))[0]?.status).toBe("auth_error");
    expect(await vault.remove("owner-1", "openai")).toBe(true);
    expect(await vault.list("owner-1")).toEqual([]);
  });
});
