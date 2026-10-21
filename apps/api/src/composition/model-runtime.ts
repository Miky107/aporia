import { MODELS, PROFILES, PROVIDERS, RUNTIME_POLICY } from "@aporia/core/generated";
import {
  catalogFromGenerated,
  createModelRegistry,
  createModelRuntime,
  policyFromGenerated,
  type ModelCatalog,
  type ModelProvider,
  type ModelRuntime,
  type RuntimeTracer,
  type SecretStore,
} from "@aporia/model-runtime";
import { createAiSdkProviders } from "@aporia/model-runtime/aisdk";
import type { EnvSource } from "../config.js";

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

export interface RuntimeOverrides {
  /** Tests inject scripted providers; production builds the aisdk adapters. */
  readonly providers?: ReadonlyMap<string, ModelProvider> | undefined;
  readonly secrets?: SecretStore | undefined;
  readonly fetch?: typeof fetch | undefined;
  /** Spans for `ai.task.<taskId>`. Absent means the runtime records nothing. */
  readonly tracer?: RuntimeTracer | undefined;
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
  const providers =
    overrides.providers ??
    createAiSdkProviders(
      catalog,
      overrides.fetch === undefined ? { secrets } : { secrets, fetch: overrides.fetch },
    );
  return createModelRuntime({
    registry: registry.value,
    providers,
    policy: policyFromGenerated(RUNTIME_POLICY),
    ...(overrides.tracer === undefined ? {} : { tracer: overrides.tracer }),
  });
}
