import { describe, expect, it } from "vitest";
import { ModelCatalogSchema, ModelEntrySchema, PricingSchema, ProviderEntrySchema } from "./catalog-schema.js";
import { makeCatalog, makeEntry } from "./test-fixtures.js";

const clone = <T>(v: T): T => structuredClone(v);

describe("catalog schema", () => {
  it("parses a valid catalog", () => {
    const catalog = makeCatalog([makeEntry("m1")], { economy: { cloud: ["m1"] } });
    expect(ModelCatalogSchema.safeParse(catalog).success).toBe(true);
  });

  it("applies the reasoningAllowance default of 0", () => {
    const entry = clone(makeEntry("m1")) as Record<string, unknown>;
    const features = { ...(entry["features"] as Record<string, unknown>) };
    delete features["reasoningAllowance"];
    const parsed = ModelEntrySchema.parse({ ...entry, features });
    expect(parsed.features.reasoningAllowance).toBe(0);
  });

  it.each([
    ["unknown top-level key", (c: Record<string, unknown>) => ({ ...c, extra: 1 })],
    ["unknown tier", (c: Record<string, unknown>) => ({ ...c, tiers: { ultra: {} } })],
    ["bad capability", (c: Record<string, unknown>) => ({ ...c, models: [{ ...makeEntry("m"), capabilities: ["telepathy"] }] })],
    ["bad costTier", (c: Record<string, unknown>) => ({ ...c, models: [{ ...makeEntry("m"), costTier: "free" }] })],
    ["non-positive contextWindow", (c: Record<string, unknown>) => ({ ...c, models: [{ ...makeEntry("m"), contextWindow: 0 }] })],
    ["empty id", (c: Record<string, unknown>) => ({ ...c, models: [{ ...makeEntry(""), id: "" }] })],
    ["unknown model key", (c: Record<string, unknown>) => ({ ...c, models: [{ ...makeEntry("m"), surprise: 1 }] })],
    ["bad privacy", (c: Record<string, unknown>) => ({ ...c, models: [{ ...makeEntry("m"), privacy: "onprem" }] })],
    ["provider without adapter", (c: Record<string, unknown>) => ({ ...c, providers: { p: {} } })],
  ])("rejects %s", (_n, mutate) => {
    const base = makeCatalog([makeEntry("m1")], {}) as unknown as Record<string, unknown>;
    expect(ModelCatalogSchema.safeParse(mutate(base)).success).toBe(false);
  });

  it("pricing allows null prices but rejects negatives and non-USD", () => {
    const ok = { currency: "USD", inputPerMTok: null, outputPerMTok: 0, cacheReadPerMTok: null, cacheWritePerMTok: null };
    expect(PricingSchema.safeParse(ok).success).toBe(true);
    expect(PricingSchema.safeParse({ ...ok, outputPerMTok: -1 }).success).toBe(false);
    expect(PricingSchema.safeParse({ ...ok, currency: "EUR" }).success).toBe(false);
  });

  it("features reject fractional token limits", () => {
    const entry = makeEntry("m");
    const bad = { ...entry, features: { ...entry.features, maxOutputTokens: 1.5 } };
    expect(ModelEntrySchema.safeParse(bad).success).toBe(false);
  });

  it("provider entries tolerate extra adapter-specific keys", () => {
    const parsed = ProviderEntrySchema.parse({ adapter: "openai", custom: 1, options: { a: 1 } });
    expect((parsed as Record<string, unknown>)["custom"]).toBe(1);
  });
});
