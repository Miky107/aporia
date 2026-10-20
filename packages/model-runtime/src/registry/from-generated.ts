import type {
  ModelEntry as GeneratedModel,
  ModelId as GeneratedModelId,
  ProfileEntry,
  ProviderId as GeneratedProviderId,
  StructuredStrategy,
  TierId,
} from "@aporia/core/generated";
import { CAPABILITIES, type Capability } from "../domain/capabilities.js";
import { DEFAULT_TIMEOUT_SCALE, type ModelCatalog, type ModelEntry, type Pricing } from "./catalog-schema.js";

/** Structural slice of `PROVIDERS` the mapper needs. */
export type GeneratedProviders = Readonly<Record<string, { readonly apiKeyEnv?: string; readonly baseUrlRequired?: boolean }>>;

export interface GeneratedCatalogSource {
  readonly models: readonly GeneratedModel[];
  readonly providers: GeneratedProviders;
  readonly profiles: Readonly<Record<string, ProfileEntry>>;
}

export interface CatalogFromGeneratedOptions {
  /** Profile whose `providers` overrides (baseUrl, apiKeyEnv) win; otherwise the first profile that sets one, in profile order. */
  readonly profile?: string;
}

const KNOWN: ReadonlySet<string> = new Set(CAPABILITIES);
const isCapability = (c: string): c is Capability => KNOWN.has(c);

const has = (list: readonly StructuredStrategy[], s: StructuredStrategy): boolean => list.includes(s);

function jsonSchemaSupport(list: readonly StructuredStrategy[]): "strict" | "loose" | "none" {
  if (has(list, "json-schema-strict")) return "strict";
  return has(list, "json-schema") ? "loose" : "none";
}

/** Generated pricing is already integer micro-USD per 1M tokens. */
function mapPricing(m: GeneratedModel): Pricing {
  const p = m.pricing;
  if (!p) return { currency: "USD", inputPerMTok: null, outputPerMTok: null, cacheReadPerMTok: null, cacheWritePerMTok: null };
  return { currency: "USD", inputPerMTok: p.input, outputPerMTok: p.output, cacheReadPerMTok: p.cachedInput, cacheWritePerMTok: p.cacheWrite };
}

/** Reasoning the model does by default but cannot be disabled (`control: none` with allowance) is `default-on`. */
function mapReasoning(m: GeneratedModel): ModelEntry["features"]["reasoning"] {
  const r = m.reasoning;
  const controllable = r.control !== "none";
  const exposed = r.outputFormat !== "none";
  const mode = controllable ? "optional" : exposed || r.allowance > 0 ? "default-on" : "none";
  return { mode, controllable, format: r.outputFormat === "inline-think-tags" ? "inline-think-tags" : "channel" };
}

function mapFeatures(m: GeneratedModel): ModelEntry["features"] {
  const so = m.structuredOutput;
  return {
    structuredOutput: { jsonSchema: jsonSchemaSupport(so), jsonObject: has(so, "json-object") },
    tools: { calling: m.tools, forcedChoice: m.tools && has(so, "forced-tool") },
    reasoning: mapReasoning(m),
    promptCache: { kind: m.promptCache.kind, maxMarkers: m.promptCache.maxMarkers, minPrefixTokens: m.promptCache.minPrefixTokens },
    streaming: { usageInStream: m.streaming.supported && m.streaming.usageInStream },
    maxOutputTokens: m.maxOutput,
    p50FirstTokenMs: m.latency.p50FirstTokenMs,
    reasoningAllowance: m.reasoning.allowance,
  };
}

const profilesOf = (id: GeneratedModelId, src: GeneratedCatalogSource): string[] =>
  Object.entries(src.profiles).filter(([, p]) => Object.values(p.tiers).some((ids) => ids.includes(id))).map(([name]) => name);

function mapModel(m: GeneratedModel, src: GeneratedCatalogSource): ModelEntry {
  return {
    id: m.id,
    provider: m.provider,
    providerModelId: m.providerModelId,
    capabilities: m.capabilities.filter(isCapability),
    costTier: m.tier,
    contextWindow: m.contextWindow,
    privacy: m.privacy,
    profiles: profilesOf(m.id, src),
    features: mapFeatures(m),
    pricing: mapPricing(m),
  };
}

type ProviderOverride = NonNullable<ProfileEntry["providers"]>[string];

/** The selected profile's override for a provider, else the first profile that sets one (profile order). */
function overrideOf(provider: string, src: GeneratedCatalogSource, profile: string | undefined): ProviderOverride | undefined {
  const preferred = profile === undefined ? undefined : src.profiles[profile]?.providers?.[provider];
  return preferred ?? Object.values(src.profiles).find((p) => p.providers?.[provider])?.providers?.[provider];
}

function mapProviders(src: GeneratedCatalogSource, profile: string | undefined): ModelCatalog["providers"] {
  return Object.fromEntries(
    Object.entries(src.providers).map(([id, p]) => {
      const override = overrideOf(id, src, profile);
      const apiKeyEnv = override?.apiKeyEnv ?? p.apiKeyEnv;
      return [
        id,
        {
          adapter: id,
          ...(override ? { baseUrlDefault: override.baseUrl } : {}),
          ...(apiKeyEnv ? { options: { apiKeyRef: apiKeyEnv } } : {}),
        },
      ];
    }),
  );
}

/** The selected profile's latency scale; profiles without one, and no profile at all, run at the default scale. */
function timeoutScaleOf(src: GeneratedCatalogSource, profile: string | undefined): number {
  const declared = profile === undefined ? undefined : src.profiles[profile]?.latency?.timeoutScale;
  return declared ?? DEFAULT_TIMEOUT_SCALE;
}

const TIERS: readonly TierId[] = ["economy", "intermediate", "advanced"];

function mapTiers(profiles: GeneratedCatalogSource["profiles"]): ModelCatalog["tiers"] {
  const entries = TIERS.map((tier) => [tier, Object.fromEntries(Object.entries(profiles).map(([name, p]) => [name, [...p.tiers[tier]]]))] as const);
  return Object.fromEntries(entries);
}

/**
 * Pure mapper from the generated contract catalog (`@aporia/core/generated`, models.yaml v2) to the runtime's normalized view.
 * Every ADR-034 §4 fact now comes from the contract; `zdr` privacy stays distinct from `cloud`.
 */
export function catalogFromGenerated(src: GeneratedCatalogSource, options: CatalogFromGeneratedOptions = {}): ModelCatalog {
  return {
    providers: mapProviders(src, options.profile),
    tiers: mapTiers(src.profiles),
    models: src.models.map((m) => mapModel(m, src)),
    timeoutScale: timeoutScaleOf(src, options.profile),
  };
}

export type { GeneratedModel, GeneratedModelId, GeneratedProviderId };
