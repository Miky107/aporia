import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogle } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModelV4 } from "@ai-sdk/provider";
import type { ProviderId } from "../../domain/ids.js";
import type { ModelProvider } from "../../ports/model-provider.js";
import type { SecretStore } from "../../ports/secrets.js";
import type { ModelCatalog } from "../../registry/catalog-schema.js";
import { FAMILIES } from "./families.js";
import { createAiSdkProvider } from "./provider.js";

type Entry = ModelCatalog["providers"][string];

export interface FactoryOptions {
  readonly secrets: SecretStore;
  /** Injected into every SDK client; the cassette recorder/replayer plugs in here. */
  readonly fetch?: typeof fetch;
}

interface Settings { readonly apiKey: string | undefined; readonly baseURL: string | undefined; readonly fetch: typeof fetch | undefined }
type ModelFactory = (s: Settings, id: ProviderId, modelId: string) => LanguageModelV4;

const base = (s: Settings): { baseURL?: string; apiKey?: string; fetch?: typeof fetch } => ({
  ...(s.baseURL === undefined ? {} : { baseURL: s.baseURL }),
  ...(s.apiKey === undefined ? {} : { apiKey: s.apiKey }),
  ...(s.fetch === undefined ? {} : { fetch: s.fetch }),
});

/** adapter kind -> SDK model factory. The only table that names vendor packages. */
const MODEL_FACTORIES: Readonly<Record<string, ModelFactory>> = {
  anthropic: (s, _id, m) => createAnthropic(base(s))(m),
  openai: (s, _id, m) => createOpenAI(base(s))(m),
  google: (s, _id, m) => createGoogle(base(s))(m),
  "openai-compatible": (s, id, m) => createOpenAICompatible({ ...base(s), name: id, baseURL: s.baseURL ?? "", includeUsage: true, supportsStructuredOutputs: true })(m),
};

const optionString = (entry: Entry, key: string): string | undefined => {
  const v = entry.options?.[key];
  return typeof v === "string" ? v : undefined;
};

/** One `ModelProvider` per catalog provider; unknown adapter kinds are skipped (the registry reports them). */
export function createAiSdkProviders(catalog: ModelCatalog, o: FactoryOptions): Map<ProviderId, ModelProvider> {
  const inlineThink = new Set(catalog.models.filter((m) => m.features.reasoning.format === "inline-think-tags").map((m) => m.providerModelId));
  const out = new Map<ProviderId, ModelProvider>();
  for (const [id, entry] of Object.entries(catalog.providers)) {
    const family = FAMILIES[entry.adapter];
    const make = MODEL_FACTORIES[entry.adapter];
    if (!family || !make) continue;
    const keyRef = optionString(entry, "apiKeyRef");
    out.set(
      id,
      createAiSdkProvider({
        id,
        family,
        inlineThinkTagModels: inlineThink,
        languageModel: async (modelId) => {
          const apiKey = keyRef === undefined ? undefined : await o.secrets.get(keyRef);
          return make({ apiKey, baseURL: entry.baseUrl ?? entry.baseUrlDefault, fetch: o.fetch }, id, modelId);
        },
      }),
    );
  }
  return out;
}
