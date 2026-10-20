import type { ModelCapabilities } from "../domain/capabilities.js";
import type { PromptContract } from "../domain/contract.js";
import type { RunContext } from "../domain/context.js";
import { DEFAULT_TIMEOUT_SCALE, type ModelCatalog, type ModelEntry } from "./catalog-schema.js";

export const baseCaps: ModelCapabilities = {
  structuredOutput: { jsonSchema: "none", jsonObject: false },
  tools: { calling: false, forcedChoice: false },
  reasoning: { mode: "none", controllable: false, format: "channel" },
  promptCache: { kind: "none", maxMarkers: 0, minPrefixTokens: 0 },
  streaming: { usageInStream: false },
  contextWindow: 100_000,
  maxOutputTokens: 4_000,
  p50FirstTokenMs: 300,
  reasoningAllowance: 0,
};

export function makeEntry(id: string, over: Partial<ModelEntry> = {}): ModelEntry {
  return {
    id,
    provider: "p",
    providerModelId: `pm-${id}`,
    capabilities: ["text_reasoning"],
    costTier: "economy",
    contextWindow: 100_000,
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
    ...over,
  };
}

export function makeCatalog(models: readonly ModelEntry[], tiers: ModelCatalog["tiers"]): ModelCatalog {
  return { providers: { p: { adapter: "x" } }, tiers, models: [...models], timeoutScale: DEFAULT_TIMEOUT_SCALE };
}

export function makeContract(over: Partial<PromptContract> = {}): PromptContract {
  return {
    taskId: "t.one",
    promptVersion: 1,
    templateHash: "h",
    costTier: "advanced",
    needs: ["text_reasoning"],
    timeoutMs: 1000,
    maxTokens: 100,
    temperature: 0,
    reasoning: "off",
    cache: "none",
    strategy: "auto",
    sections: { system: "sys" },
    ...over,
  };
}

export function makeCtx(mode: RunContext["tenancy"]["mode"], privacy: "cloud" | "local_only"): RunContext {
  return {
    sessionId: "s",
    turnId: "t",
    assembled: { blocks: [] },
    signal: new AbortController().signal,
    tenancy: { mode, privacy, budget: { limitMicroUsd: null, spentMicroUsd: 0, reservedMicroUsd: 0 } },
    aiMode: "live",
  };
}
