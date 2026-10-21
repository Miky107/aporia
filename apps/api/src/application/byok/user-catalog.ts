import type { ModelCatalog, ModelEntry, SecretStore } from "@aporia/model-runtime";
import {
  MODEL_TIERS,
  type CredentialStatus,
  type ModelTier,
  type StoredCredential,
  type TierModels,
} from "../../ports/credential-vault.js";
import {
  byokProvider,
  effectiveBaseUrl,
  isFreeText,
  isRoutable,
  routingRank,
  type ByokProvider,
} from "./providers.js";
import { effectiveModels, type TierSource } from "./tier-options.js";

/** Statuses that wait on the learner (a new key, another model, more credit) before the connection runs again. */
const BLOCKED: ReadonlySet<CredentialStatus> = new Set(["auth_error", "model_not_found", "quota"]);

/** Candidate-list keys model-runtime reads: `dev` for tenancy local, `cloud` for every other tenancy, byok included. */
const ROUTING_KEYS = ["cloud", "dev"] as const;

/**
 * Conservative features for a model models.yaml does not know: JSON-object output (OpenAI-compatible endpoints
 * accept it), no tools, no prompt cache. Pricing is unknown, so the ledger records zero for these calls.
 */
const FREE_TEXT_FEATURES: ModelEntry["features"] = {
  structuredOutput: { jsonSchema: "none", jsonObject: true },
  tools: { calling: false, forcedChoice: false },
  reasoning: { mode: "none", controllable: false, format: "channel" },
  promptCache: { kind: "none", maxMarkers: 0, minPrefixTokens: 0 },
  streaming: { usageInStream: true },
  maxOutputTokens: 8192,
  p50FirstTokenMs: 1000,
  reasoningAllowance: 0,
};
const FREE_TEXT_CONTEXT_WINDOW = 128_000;
const UNKNOWN_PRICING: ModelEntry["pricing"] = {
  currency: "USD",
  inputPerMTok: 0,
  outputPerMTok: 0,
  cacheReadPerMTok: 0,
  cacheWritePerMTok: 0,
};

/** One text connection with the model each tier would run on it. */
export interface UserRoute {
  readonly provider: ByokProvider;
  readonly credential: StoredCredential;
  readonly models: TierModels;
}

export interface UserCatalog {
  readonly catalog: ModelCatalog;
  /** Resolves `apiKeyRef` (the connection's provider id) to the learner's key, per call. */
  readonly secrets: SecretStore;
  /** Catalog model id → stored provider id, to attribute a failed attempt to its connection. */
  readonly providerOf: ReadonlyMap<string, string>;
  /** Every key in the catalog, so error text can be scrubbed of them. */
  readonly keys: readonly string[];
}

/** Text connections in routing order, one per provider, each with its effective model per tier. */
export function routesOf(
  source: TierSource,
  credentials: readonly StoredCredential[],
): readonly UserRoute[] {
  const routes = credentials.flatMap((credential) => {
    const provider = byokProvider(credential.provider);
    if (provider === undefined || !isRoutable(provider)) return [];
    return [{ provider, credential, models: effectiveModels(source, provider, credential.models) }];
  });
  const sorted = [...routes].sort(
    (a, b) => routingRank(a.provider.id) - routingRank(b.provider.id),
  );
  return sorted.filter(
    (route, index) => sorted.findIndex((r) => r.provider.id === route.provider.id) === index,
  );
}

/** A connection runs tasks unless it waits on the learner or has no model for any tier. */
export function isUsable(route: UserRoute): boolean {
  return !BLOCKED.has(route.credential.status) && Object.keys(route.models).length > 0;
}

const freeTextId = (provider: string, model: string): string => `byok:${provider}:${model}`;

function modelEntry(source: TierSource, route: UserRoute, model: string): ModelEntry | undefined {
  const provider = route.provider.id;
  if (isFreeText(route.provider)) {
    return {
      id: freeTextId(provider, model),
      provider,
      providerModelId: model,
      capabilities: ["text_reasoning", "structured_output"],
      costTier: "economy",
      contextWindow: FREE_TEXT_CONTEXT_WINDOW,
      privacy: "cloud",
      features: FREE_TEXT_FEATURES,
      pricing: UNKNOWN_PRICING,
    };
  }
  const known = source.catalog.models.find((entry) => entry.id === model);
  return known === undefined ? undefined : { ...known, provider };
}

function providerEntry(route: UserRoute): ModelCatalog["providers"][string] {
  const baseUrl = effectiveBaseUrl(route.provider, route.credential.baseUrl);
  return {
    adapter: route.provider.adapter ?? "",
    ...(baseUrl === undefined ? {} : { baseUrl }),
    options: { apiKeyRef: route.provider.id },
  };
}

interface Draft {
  readonly models: Map<string, ModelEntry>;
  readonly tiers: Record<ModelTier, string[]>;
  readonly providerOf: Map<string, string>;
}

function addRoute(source: TierSource, draft: Draft, route: UserRoute): void {
  for (const tier of MODEL_TIERS) {
    const model = route.models[tier];
    const entry = model === undefined ? undefined : modelEntry(source, route, model);
    if (entry === undefined) continue;
    draft.models.set(entry.id, entry);
    draft.providerOf.set(entry.id, route.credential.provider);
    if (!draft.tiers[tier].includes(entry.id)) draft.tiers[tier].push(entry.id);
  }
}

const routingLists = (ids: readonly string[]): Record<string, string[]> =>
  Object.fromEntries(ROUTING_KEYS.map((key) => [key, [...ids]]));

/**
 * The learner's own catalog: their usable connections only, each tier listing the models they run in routing order.
 * With no usable connection the catalog is empty, so a task finds no route instead of reaching the operator's keys.
 */
export function buildUserCatalog(source: TierSource, routes: readonly UserRoute[]): UserCatalog {
  const usable = routes.filter(isUsable);
  const draft: Draft = {
    models: new Map(),
    tiers: { economy: [], intermediate: [], advanced: [] },
    providerOf: new Map(),
  };
  for (const route of usable) addRoute(source, draft, route);
  const keys = new Map<string, string>(
    usable.map((route) => [route.provider.id, route.credential.apiKey]),
  );
  return {
    catalog: {
      providers: Object.fromEntries(
        usable.map((route) => [route.provider.id, providerEntry(route)]),
      ),
      tiers: {
        economy: routingLists(draft.tiers.economy),
        intermediate: routingLists(draft.tiers.intermediate),
        advanced: routingLists(draft.tiers.advanced),
      },
      models: [...draft.models.values()],
      timeoutScale: source.catalog.timeoutScale,
    },
    secrets: { get: (ref) => Promise.resolve(keys.get(ref)) },
    providerOf: draft.providerOf,
    keys: [...keys.values()],
  };
}
