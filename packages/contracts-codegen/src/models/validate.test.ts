import { describe, expect, it } from "vitest";
import { parseModels } from "./validate.js";

const model = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: "m1", provider: "acme", providerModelId: "m1", tier: "economy", capabilities: ["text"], contextWindow: 1000, maxOutput: 100,
  structuredOutput: ["prompted"], reasoning: { control: "none", allowance: 0, outputFormat: "none" }, promptCache: { kind: "none", maxMarkers: 0, minPrefixTokens: 0 }, latency: { p50FirstTokenMs: 500 }, privacy: "cloud", streaming: { supported: true, usageInStream: false }, tools: false,
  pricing: { input: 1, output: 2, cachedInput: 0, cacheWrite: 0, verified: false }, ...over,
});

const doc = (models: unknown[] = [model()], profile: Record<string, unknown> = {}): Record<string, unknown> => ({
  version: 2,
  providers: { acme: {} },
  tiers: { economy: { degradesTo: null } },
  profiles: { default: { allowPrivacy: ["cloud"], tiers: { economy: ["m1"] }, ...profile } },
  models,
});

describe("parseModels", () => {
  it("accepts a valid document", () => {
    expect(parseModels(doc()).models).toHaveLength(1);
  });

  it("rejects cloud models without pricing", () => {
    expect(() => parseModels(doc([model({ pricing: null })]))).toThrow(/need pricing/);
  });

  it("rejects unknown provider, tier and profile references", () => {
    expect(() => parseModels(doc([model({ provider: "x", tier: "y" })]))).toThrow(/unknown provider.*unknown tier/s);
    expect(() => parseModels(doc([model()], { tiers: { economy: ["ghost"] } }))).toThrow(/unknown model "ghost"/);
  });

  it("rejects duplicate ids and privacy not allowed by the profile", () => {
    expect(() => parseModels(doc([model(), model()]))).toThrow(/duplicate model id/);
    expect(() => parseModels(doc([model({ privacy: "local", pricing: null })]))).toThrow(/not allowed by the profile/);
  });

  it("rejects non-integer prices and tier cycles", () => {
    expect(() => parseModels(doc([model({ pricing: { input: 0.5, output: 1, cachedInput: 0, cacheWrite: 0, verified: true } })]))).toThrow(/pricing/);
    const cyclic = { ...doc(), tiers: { economy: { degradesTo: "advanced" }, advanced: { degradesTo: "economy" } } };
    expect(() => parseModels(cyclic)).toThrow(/cycle/);
  });

  it("requires a baseUrl for providers that need one", () => {
    const d = { ...doc(), providers: { acme: { baseUrlRequired: true } } };
    expect(() => parseModels(d)).toThrow(/needs a baseUrl/);
  });

  it("keeps cache kind, markers and streaming usage consistent", () => {
    const cache = (kind: string, maxMarkers: number): Record<string, unknown> => ({ promptCache: { kind, maxMarkers, minPrefixTokens: 1024 } });
    expect(() => parseModels(doc([model(cache("explicit-markers", 0))]))).toThrow(/needs maxMarkers/);
    expect(() => parseModels(doc([model(cache("automatic", 2))]))).toThrow(/only applies to explicit-markers/);
    expect(() => parseModels(doc([model({ streaming: { supported: false, usageInStream: true } })]))).toThrow(/usageInStream/);
  });

  it("keeps base URLs per profile and rejects overrides for unknown providers", () => {
    const profiles = { default: { allowPrivacy: ["cloud"], tiers: { economy: ["m1"] }, providers: { acme: { baseUrl: "https://eu.example.com/v1" }, ghost: { baseUrl: "https://x.example.com" } } } };
    expect(() => parseModels({ ...doc(), profiles })).toThrow(/unknown provider "ghost"/);
    const ok = { default: { ...profiles.default, providers: { acme: { baseUrl: "https://eu.example.com/v1" } } } };
    expect(parseModels({ ...doc(), profiles: ok }).profiles["default"]?.providers?.["acme"]?.baseUrl).toBe("https://eu.example.com/v1");
  });

  it("accepts an optional positive latency timeoutScale per profile and rejects out-of-range values", () => {
    const withScale = (timeoutScale: number): Record<string, unknown> => ({ profiles: { default: { allowPrivacy: ["cloud"], tiers: { economy: ["m1"] }, latency: { timeoutScale } } } });
    expect(parseModels({ ...doc(), ...withScale(5) }).profiles["default"]?.latency?.timeoutScale).toBe(5);
    expect(() => parseModels({ ...doc(), ...withScale(0) })).toThrow(/timeoutScale/);
    expect(() => parseModels({ ...doc(), ...withScale(21) })).toThrow(/timeoutScale/);
    expect(() => parseModels({ ...doc(), profiles: { default: { allowPrivacy: ["cloud"], tiers: { economy: ["m1"] }, latency: { p50: 1 } } } })).toThrow(/latency/);
  });
});
