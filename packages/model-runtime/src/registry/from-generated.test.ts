import { MODELS, PROFILES, PROVIDERS, RUNTIME_POLICY } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { policyFromGenerated } from "../engine/from-policy.js";
import { ModelCatalogSchema } from "./catalog-schema.js";
import { catalogFromGenerated } from "./from-generated.js";
import { createModelRegistry } from "./models.js";

const catalog = catalogFromGenerated({ models: MODELS, providers: PROVIDERS, profiles: PROFILES });

describe("catalogFromGenerated", () => {
  it("produces a catalog that passes the runtime schema and boot validation", () => {
    expect(ModelCatalogSchema.safeParse(catalog).success).toBe(true);
    expect(createModelRegistry(catalog).ok).toBe(true);
  });

  it("derives structured-output support from the preference list", () => {
    const haiku = catalog.models.find((m) => m.id === "claude-haiku-5-5");
    expect(haiku?.features.structuredOutput.jsonSchema).toBe("strict");
    expect(haiku?.features.tools.forcedChoice).toBe(true);
    expect(haiku?.features.promptCache.kind).toBe("explicit-markers");
  });

  it("keeps integer micro-USD pricing as generated", () => {
    const generated = MODELS.find((m) => m.id === "claude-haiku-5-5");
    expect(catalog.models.find((m) => m.id === "claude-haiku-5-5")?.pricing.inputPerMTok).toBe(generated?.pricing?.input);
    expect(catalog.models.every((m) => m.pricing.inputPerMTok === null || Number.isInteger(m.pricing.inputPerMTok))).toBe(true);
  });

  it("carries tiers per profile, provider keys and the local base URL", () => {
    expect(catalog.tiers.economy?.default?.[0]).toBe("claude-haiku-5-5");
    expect(catalog.providers.anthropic?.options?.apiKeyRef).toBe("ANTHROPIC_API_KEY");
    expect(catalog.providers["openai-compatible"]?.baseUrlDefault).toBe("http://localhost:11434/v1");
    expect(catalog.models.find((m) => m.id === "claude-haiku-5-5")?.profiles).toContain("default");
  });
});

describe("policyFromGenerated", () => {
  it("maps RUNTIME_POLICY, with the socratic_text give-up", () => {
    const p = policyFromGenerated(RUNTIME_POLICY);
    expect(p.stallFailoverMs).toBe(6000);
    expect(p.retryBackoffMs).toBe(200);
    expect(p.ladder.at(-1)).toEqual({ kind: "give-up", reason: "socratic_text" });
    expect(p.strategyOrder[0]).toBe("json-schema-strict");
  });
});

describe("catalogFromGenerated v2 facts", () => {
  const generated = MODELS.find((m) => m.id === "claude-haiku-5-5");
  const haiku = catalog.models.find((m) => m.id === "claude-haiku-5-5");
  if (!generated || !haiku) throw new Error("claude-haiku-5-5 missing from catalog");

  it("maps cache write price and prompt-cache limits from the contract", () => {
    expect(haiku.pricing.cacheWritePerMTok).toBe(generated.pricing?.cacheWrite);
    expect(haiku.features.promptCache.minPrefixTokens).toBe(generated.promptCache.minPrefixTokens);
  });

  it("maps latency, reasoning allowance and streaming usage from the contract", () => {
    expect(haiku.features.p50FirstTokenMs).toBe(generated.latency.p50FirstTokenMs);
    expect(haiku.features.reasoningAllowance).toBe(generated.reasoning.allowance);
    expect(haiku.features.streaming.usageInStream).toBe(generated.streaming.usageInStream);
  });

  it("maps the local model as a controllable reasoning channel and selects a profile's provider override", () => {
    const local = catalog.models.find((m) => m.id === "local-deepseek-v4-1-flash");
    expect(local?.features.reasoning).toEqual({ mode: "optional", controllable: true, format: "channel" });
    const inlineModel = { ...generated, reasoning: { control: "none", allowance: 512, outputFormat: "inline-think-tags" } } as const;
    const inline = catalogFromGenerated({ models: [inlineModel], providers: PROVIDERS, profiles: PROFILES }).models[0];
    expect(inline?.features.reasoning).toEqual({ mode: "default-on", controllable: false, format: "inline-think-tags" });
    const scoped = catalogFromGenerated({ models: MODELS, providers: PROVIDERS, profiles: PROFILES }, { profile: "local" });
    expect(scoped.providers["openai-compatible"]?.baseUrlDefault).toBe(PROFILES.local.providers?.["openai-compatible"]?.baseUrl);
  });

  it("takes the timeoutScale of the selected profile and defaults to 1 without one", () => {
    expect(catalogFromGenerated({ models: MODELS, providers: PROVIDERS, profiles: PROFILES }, { profile: "local" }).timeoutScale).toBe(5);
    expect(catalogFromGenerated({ models: MODELS, providers: PROVIDERS, profiles: PROFILES }, { profile: "default" }).timeoutScale).toBe(1);
    expect(catalog.timeoutScale).toBe(1);
  });

  it("defaults the scale when the input carries none", () => {
    expect(ModelCatalogSchema.parse({ ...catalog, timeoutScale: undefined }).timeoutScale).toBe(1);
    expect(ModelCatalogSchema.safeParse({ ...catalog, timeoutScale: 0 }).success).toBe(false);
  });
});
