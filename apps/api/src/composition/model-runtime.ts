import { join } from "node:path";
import { MODELS, PROFILES, PROVIDERS, RUNTIME_POLICY } from "@aporia/core/generated";
import {
  catalogFromGenerated,
  createModelRegistry,
  createModelRuntime,
  policyFromGenerated,
  type ModelCatalog,
  type CostLedger,
  type ModelProvider,
  type ModelRuntime,
  type ResponseCache,
  type RuntimeTracer,
  type SecretStore,
} from "@aporia/model-runtime";
import { createAiSdkProviders } from "@aporia/model-runtime/aisdk";
import type { EnvSource } from "../config.js";
import { createJsonlLedger } from "../infrastructure/model-store/jsonl-ledger.js";
import { createJsonlResponseCache } from "../infrastructure/model-store/jsonl-response-cache.js";

export type ProfileName = keyof typeof PROFILES;

/** Provider kind that talks to any OpenAI-compatible endpoint (Ollama, LM Studio, vLLM). */
const OPENAI_COMPATIBLE = "openai-compatible";

/**
 * model-runtime looks candidate lists up under `dev` (tenancy local) and `cloud` (every other tenancy), while the
 * generated catalog keys them by profile name. Both keys point at the profile the operator selected.
 */
const ROUTING_KEYS = ["dev", "cloud"] as const;

export interface RuntimeSettings {
  readonly profile: ProfileName;
  readonly openAiCompatibleBaseUrl?: string | undefined;
}

export function createEnvSecretStore(env: EnvSource): SecretStore {
  return { get: (ref) => Promise.resolve(env[ref]) };
}

function selectProfile(catalog: ModelCatalog, profile: ProfileName): ModelCatalog["tiers"] {
  const entries = Object.entries(catalog.tiers).map(([tier, lists]) => {
    const selected = lists?.[profile] ?? [];
    return [
      tier,
      { [profile]: selected, ...Object.fromEntries(ROUTING_KEYS.map((key) => [key, selected])) },
    ] as const;
  });
  return Object.fromEntries(entries);
}

function withBaseUrl(
  providers: ModelCatalog["providers"],
  baseUrl: string | undefined,
): ModelCatalog["providers"] {
  if (baseUrl === undefined) return providers;
  return Object.fromEntries(
    Object.entries(providers).map(([id, entry]) => [
      id,
      entry.adapter === OPENAI_COMPATIBLE ? { ...entry, baseUrl } : entry,
    ]),
  );
}

/** The generated catalog narrowed to the selected profile, with the operator's endpoint override applied. */
export function buildCatalog(settings: RuntimeSettings): ModelCatalog {
  const base = catalogFromGenerated(
    { models: MODELS, providers: PROVIDERS, profiles: PROFILES },
    { profile: settings.profile },
  );
  return {
    ...base,
    providers: withBaseUrl(base.providers, settings.openAiCompatibleBaseUrl),
    tiers: selectProfile(base, settings.profile),
  };
}

/** Persistent or memory stores of the runtime. Absent members keep the runtime's memory defaults. */
export interface RuntimeStores {
  readonly cache?: ResponseCache | undefined;
  readonly ledger?: CostLedger | undefined;
}

/** Stores under `APORIA_DATA_DIR/cache`: a response cache and a spend ledger, both JSON Lines. No data dir means memory. */
export function modelStoresIn(dataDir: string | undefined): RuntimeStores {
  if (dataDir === undefined) return {};
  const dir = join(dataDir, "cache");
  return {
    cache: createJsonlResponseCache(join(dir, "responses.jsonl")),
    ledger: createJsonlLedger(join(dir, "ledger.jsonl")),
  };
}

export interface RuntimeOverrides {
  /** Tests inject scripted providers; production builds the aisdk adapters. */
  readonly providers?: ReadonlyMap<string, ModelProvider> | undefined;
  /** Agent providers of the desktop runtime, added to whichever providers were chosen above. */
  readonly agentProviders?: ReadonlyMap<string, ModelProvider> | undefined;
  readonly secrets?: SecretStore | undefined;
  readonly fetch?: typeof fetch | undefined;
  /** Spans for `ai.task.<taskId>`. Absent means the runtime records nothing. */
  readonly tracer?: RuntimeTracer | undefined;
  /** Overrides the stores; absent means `APORIA_DATA_DIR` decides. */
  readonly stores?: RuntimeStores | undefined;
}

/** Adds the desktop agent providers to the hosted ones. Absent agents leave the hosted map as it is. */
function withAgentProviders(
  base: ReadonlyMap<string, ModelProvider>,
  agents: ReadonlyMap<string, ModelProvider> | undefined,
): ReadonlyMap<string, ModelProvider> {
  return agents === undefined ? base : new Map([...base, ...agents]);
}

/** The unguarded model runtime of the selected profile. Throws with every catalog problem listed. */
export function createRuntimeFromCatalog(
  catalog: ModelCatalog,
  env: EnvSource,
  overrides: RuntimeOverrides = {},
): ModelRuntime {
  const registry = createModelRegistry(catalog);
  if (!registry.ok) throw new Error(`invalid model catalog: ${registry.error.join("; ")}`);
  const secrets = overrides.secrets ?? createEnvSecretStore(env);
  const base =
    overrides.providers ??
    createAiSdkProviders(
      catalog,
      overrides.fetch === undefined ? { secrets } : { secrets, fetch: overrides.fetch },
    );
  const providers = withAgentProviders(base, overrides.agentProviders);
  const stores = overrides.stores ?? modelStoresIn(env.APORIA_DATA_DIR);
  return createModelRuntime({
    registry: registry.value,
    providers,
    policy: policyFromGenerated(RUNTIME_POLICY),
    ...(overrides.tracer === undefined ? {} : { tracer: overrides.tracer }),
    ...(stores.cache === undefined ? {} : { cache: stores.cache }),
    ...(stores.ledger === undefined ? {} : { ledger: stores.ledger }),
  });
}
