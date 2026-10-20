import { ModelCatalogSchema, createModelRegistry, type ModelCatalog, type ModelRegistry } from "@aporia/model-runtime";

const CAPABILITIES = ["text_reasoning", "structured_output"] as const;

const entry = (id: string, costTier: "economy" | "intermediate" | "advanced"): ModelCatalog["models"][number] => ({
  id,
  provider: "p",
  providerModelId: `scripted-${id}`,
  capabilities: [...CAPABILITIES],
  costTier,
  contextWindow: 200_000,
  privacy: "cloud",
  features: {
    structuredOutput: { jsonSchema: "strict", jsonObject: true },
    tools: { calling: true, forcedChoice: true },
    reasoning: { mode: "none", controllable: false, format: "channel" },
    promptCache: { kind: "none", maxMarkers: 0, minPrefixTokens: 0 },
    streaming: { usageInStream: true },
    maxOutputTokens: 4_000,
    p50FirstTokenMs: 300,
    reasoningAllowance: 0,
  },
  pricing: { currency: "USD", inputPerMTok: 1_000_000, outputPerMTok: 2_000_000, cacheReadPerMTok: 100_000, cacheWritePerMTok: 1_250_000 },
});

/** One scripted provider serving one model per tier: the router tells tasks apart by their output schema name. */
export function testRegistry(): ModelRegistry {
  const lists = (id: string): Record<string, string[]> => ({ cloud: [id], dev: [id] });
  const catalog = ModelCatalogSchema.parse({
    providers: { p: { adapter: "scripted" } },
    tiers: { economy: lists("E1"), intermediate: lists("I1"), advanced: lists("A1") },
    models: [entry("E1", "economy"), entry("I1", "intermediate"), entry("A1", "advanced")],
  });
  const made = createModelRegistry(catalog);
  if (!made.ok) throw new Error(made.error.join("; "));
  return made.value;
}
