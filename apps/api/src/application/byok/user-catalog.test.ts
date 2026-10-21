import { describe, expect, it } from "vitest";
import { byokSource, storedCredential } from "../../test-support/byok-kit.js";
import { buildUserCatalog, isUsable, routesOf } from "./user-catalog.js";

const source = byokSource();

describe("routesOf", () => {
  it("keeps text connections in routing order, one per provider", () => {
    const routes = routesOf(source, [
      storedCredential("openai"),
      storedCredential("deepgram"),
      storedCredential("anthropic"),
      storedCredential("custom", {
        baseUrl: "https://llm.example.com/v1",
        models: { economy: "m" },
      }),
    ]);
    expect(routes.map((route) => route.provider.id)).toEqual([
      "anthropic",
      "openai",
      "openai-compatible",
    ]);
    expect(routes[1]?.models).toEqual({
      economy: "gpt-5-mini",
      intermediate: "gpt-5",
      advanced: "gpt-5",
    });
  });
});

describe("isUsable", () => {
  it("skips connections waiting on the learner and those without models", () => {
    const [blocked] = routesOf(source, [storedCredential("openai", { status: "auth_error" })]);
    const [modelless] = routesOf(source, [storedCredential("openrouter")]);
    const [flaky] = routesOf(source, [storedCredential("openai", { status: "network" })]);
    expect(blocked === undefined ? undefined : isUsable(blocked)).toBe(false);
    expect(modelless === undefined ? undefined : isUsable(modelless)).toBe(false);
    expect(flaky === undefined ? undefined : isUsable(flaky)).toBe(true);
  });
});

describe("buildUserCatalog", () => {
  it("lists only the learner's models per tier under both routing keys, with their keys", async () => {
    const anthropic = storedCredential("anthropic");
    const openai = storedCredential("openai", { models: { advanced: "gpt-5" } });
    const user = buildUserCatalog(source, routesOf(source, [openai, anthropic]));
    expect(user.catalog.tiers.economy).toEqual({
      cloud: ["claude-haiku-5-5", "gpt-5-mini"],
      dev: ["claude-haiku-5-5", "gpt-5-mini"],
    });
    expect(user.catalog.providers["openai"]).toEqual({
      adapter: "openai",
      options: { apiKeyRef: "openai" },
    });
    expect(
      user.catalog.models.every((model) => ["anthropic", "openai"].includes(model.provider)),
    ).toBe(true);
    expect(await user.secrets.get("openai")).toBe(openai.apiKey);
    expect(user.providerOf.get("gpt-5-mini")).toBe("openai");
    expect(user.keys).toEqual([anthropic.apiKey, openai.apiKey]);
  });

  it("describes free-text models conservatively on the preset endpoint", () => {
    const user = buildUserCatalog(
      source,
      routesOf(source, [storedCredential("openrouter", { models: { economy: "meta/llama-4" } })]),
    );
    const [model] = user.catalog.models;
    expect(model).toMatchObject({
      id: "byok:openrouter:meta/llama-4",
      providerModelId: "meta/llama-4",
      capabilities: ["text_reasoning", "structured_output"],
    });
    expect(model?.features.tools.calling).toBe(false);
    expect(user.catalog.providers["openrouter"]).toMatchObject({
      adapter: "openai-compatible",
      baseUrl: "https://openrouter.ai/api/v1",
    });
    expect(user.catalog.tiers.advanced?.["cloud"]).toEqual(["byok:openrouter:meta/llama-4"]);
  });

  it("is empty when no connection is usable, so nothing reaches the operator's keys", async () => {
    const user = buildUserCatalog(
      source,
      routesOf(source, [storedCredential("openai", { status: "quota" })]),
    );
    expect(user.catalog.models).toEqual([]);
    expect(user.catalog.providers).toEqual({});
    expect(user.catalog.tiers.economy).toEqual({ cloud: [], dev: [] });
    expect(await user.secrets.get("openai")).toBeUndefined();
  });
});
