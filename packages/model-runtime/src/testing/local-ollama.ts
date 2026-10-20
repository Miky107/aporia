import { ModelCatalogSchema, type ModelCatalog } from "../registry/catalog-schema.js";

export interface OllamaProfileOptions {
  readonly baseUrl?: string;
  readonly localModel?: string;
  readonly cloudModel?: string;
}

const base = {
  structuredOutput: { jsonSchema: "loose", jsonObject: true },
  tools: { calling: true, forcedChoice: false },
  streaming: { usageInStream: true },
  promptCache: { kind: "none", maxMarkers: 0, minPrefixTokens: 0 },
  maxOutputTokens: 4096,
  p50FirstTokenMs: 800,
} as const;

const free = { currency: "USD", inputPerMTok: null, outputPerMTok: null, cacheReadPerMTok: null, cacheWritePerMTok: null } as const;
/** Ollama cloud is subscription-billed: zero marginal price, but non-null so the cloud-pricing check holds. */
const subscription = { currency: "USD", inputPerMTok: 0, outputPerMTok: 0, cacheReadPerMTok: 0, cacheWritePerMTok: 0 } as const;

/**
 * Developer profile for a local Ollama (ADR-034 §7): a local model (privacy `local`) and a `:cloud` model
 * (privacy `cloud`, so `local_only` tenancy excludes it). Thinking behavior of the cloud model is verified live.
 */
export function ollamaCatalog(o: OllamaProfileOptions = {}): ModelCatalog {
  const local = o.localModel ?? "llama3.2";
  const cloud = o.cloudModel ?? "deepseek-v4.1-flash:cloud";
  return ModelCatalogSchema.parse({
    providers: { ollama: { adapter: "openai-compatible", baseUrlDefault: o.baseUrl ?? "http://localhost:11434/v1" } },
    tiers: { economy: { dev: ["ollama.local", "ollama.cloud"] }, intermediate: { dev: ["ollama.cloud", "ollama.local"] }, advanced: { dev: ["ollama.cloud"] } },
    models: [
      {
        id: "ollama.local", provider: "ollama", providerModelId: local, capabilities: ["text_reasoning", "structured_output"],
        costTier: "economy", contextWindow: 32768, privacy: "local", profiles: ["dev"], pricing: free,
        features: { ...base, reasoning: { mode: "none", controllable: false, format: "channel" } },
      },
      {
        id: "ollama.cloud", provider: "ollama", providerModelId: cloud, capabilities: ["text_reasoning", "structured_output"],
        costTier: "intermediate", contextWindow: 131072, privacy: "cloud", profiles: ["dev"], pricing: subscription,
        features: { ...base, reasoning: { mode: "default-on", controllable: true, format: "channel" }, reasoningAllowance: 2048 },
      },
    ],
  });
}
