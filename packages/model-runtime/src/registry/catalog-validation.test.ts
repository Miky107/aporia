import { describe, expect, it } from "vitest";
import { validateCatalog } from "./catalog-validation.js";
import { makeCatalog, makeEntry } from "./test-fixtures.js";

describe("validateCatalog", () => {
  it("accepts a consistent catalog", () => {
    expect(validateCatalog(makeCatalog([makeEntry("a"), makeEntry("b")], { economy: { cloud: ["a", "b"] } }))).toEqual([]);
  });

  it("reports duplicate model ids", () => {
    expect(validateCatalog(makeCatalog([makeEntry("a"), makeEntry("a")], {}))).toEqual(["duplicate model id a"]);
  });

  it("reports unknown providers", () => {
    expect(validateCatalog(makeCatalog([makeEntry("a", { provider: "ghost" })], {}))).toEqual(["model a: unknown provider ghost"]);
  });

  it("reports cloud models with any null price, but allows null on local models", () => {
    const nullPricing = { currency: "USD", inputPerMTok: 1, outputPerMTok: null, cacheReadPerMTok: 0, cacheWritePerMTok: 0 } as const;
    expect(validateCatalog(makeCatalog([makeEntry("c", { pricing: nullPricing })], {}))).toEqual(["model c: cloud model with null pricing"]);
    expect(validateCatalog(makeCatalog([makeEntry("l", { privacy: "local", pricing: nullPricing })], {}))).toEqual([]);
  });

  it("reports maxOutputTokens exceeding the context window", () => {
    const entry = makeEntry("a", { contextWindow: 1000 });
    expect(validateCatalog(makeCatalog([entry], {}))).toEqual(["model a: maxOutputTokens exceeds contextWindow"]);
  });

  it("reports dangling tier references with their path", () => {
    const catalog = makeCatalog([makeEntry("a")], { economy: { cloud: ["a", "zzz"] }, advanced: { dev: ["nope"] } });
    expect(validateCatalog(catalog)).toEqual(["tiers.economy.cloud: unknown model zzz", "tiers.advanced.dev: unknown model nope"]);
  });

  it("collects every problem rather than stopping at the first", () => {
    const catalog = makeCatalog([makeEntry("a", { provider: "ghost" }), makeEntry("a", { contextWindow: 10 })], { economy: { cloud: ["x"] } });
    expect(validateCatalog(catalog).length).toBe(4);
  });

  it("tolerates tiers with an undefined profile map", () => {
    expect(validateCatalog(makeCatalog([makeEntry("a")], { economy: undefined }))).toEqual([]);
  });
});
