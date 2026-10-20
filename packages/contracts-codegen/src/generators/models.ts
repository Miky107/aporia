import { exportConst, unionType } from "../emit/literal.js";
import { parseModels } from "../models/validate.js";
import type { Generator } from "./types.js";

const TYPES = `export interface ModelPricing {
  /** Integer micro-USD per 1M tokens. */
  readonly input: number;
  readonly output: number;
  readonly cachedInput: number;
  /** Cost of writing a prompt-cache entry; 0 when the vendor does not bill writes. */
  readonly cacheWrite: number;
  /** false = not confirmed against the vendor price list; treat as an estimate. */
  readonly verified: boolean;
  /** Date (YYYY-MM-DD) the price was checked against the vendor page in source. */
  readonly verifiedAt?: string;
  readonly source?: string;
}

export interface ModelEntry {
  readonly id: ModelId;
  readonly provider: ProviderId;
  readonly providerModelId: string;
  readonly tier: TierId;
  readonly capabilities: readonly ModelCapability[];
  readonly contextWindow: number;
  readonly maxOutput: number;
  readonly structuredOutput: readonly StructuredStrategy[];
  readonly reasoning: {
    readonly control: "none" | "effort" | "budget" | "toggle";
    /** Extra output tokens to budget for reasoning the model does by default. */
    readonly allowance: number;
    /** How reasoning text comes back: not exposed, a separate channel, or inline think tags. */
    readonly outputFormat: "none" | "channel" | "inline-think-tags";
  };
  readonly promptCache: {
    readonly kind: "none" | "explicit-markers" | "automatic";
    readonly maxMarkers: number;
    readonly minPrefixTokens: number;
  };
  /** Seed estimate of the median time to first token; operators tune it from traces. */
  readonly latency: { readonly p50FirstTokenMs: number };
  readonly privacy: "local" | "cloud" | "zdr";
  readonly streaming: { readonly supported: boolean; readonly usageInStream: boolean };
  readonly tools: boolean;
  readonly pricing: ModelPricing | null;
}

export interface ProfileEntry {
  readonly allowPrivacy: readonly ("local" | "cloud" | "zdr")[];
  readonly providers?: Readonly<Record<string, { readonly baseUrl: string; readonly apiKeyEnv?: string }>>;
  /** Scales every per-task deadline and turn limit; absent = 1. */
  readonly latency?: { readonly timeoutScale: number };
  /** Ordered candidates per tier; first = preferred, the rest = same-tier failover. */
  readonly tiers: Readonly<Record<TierId, readonly ModelId[]>>;
}
`;

export const modelsGenerator: Generator = {
  file: "models.ts",
  generate: (ctx) => {
    const doc = parseModels(ctx.load("models.yaml"));
    const strategies = doc.models.flatMap((m) => m.structuredOutput);
    return [
      `export type ModelId = ${unionType(doc.models.map((m) => m.id))};`,
      `export type ProviderId = ${unionType(Object.keys(doc.providers))};`,
      `export type TierId = ${unionType(Object.keys(doc.tiers))};`,
      `export type ProfileId = ${unionType(Object.keys(doc.profiles))};`,
      `export type ModelCapability = ${unionType(doc.models.flatMap((m) => m.capabilities))};`,
      `export type StructuredStrategy = ${unionType(strategies)};\n`,
      TYPES,
      exportConst("MODELS", "readonly ModelEntry[]", doc.models),
      exportConst("PROVIDERS", "Readonly<Record<ProviderId, { readonly apiKeyEnv?: string; readonly baseUrlRequired?: boolean }>>", doc.providers),
      "/** Tier -> the tier a total failure degrades to (null = bottom). */",
      exportConst("TIER_DEGRADES_TO", "Readonly<Record<TierId, TierId | null>>", Object.fromEntries(Object.entries(doc.tiers).map(([k, v]) => [k, v.degradesTo]))),
      exportConst("PROFILES", "Readonly<Record<ProfileId, ProfileEntry>>", doc.profiles),
      exportConst("AUDIO_MODELS", "readonly { readonly id: string; readonly provider: string; readonly kind: \"transcription\" | \"synthesis\"; readonly privacy: \"local\" | \"cloud\" | \"zdr\" }[]", doc.audio),
    ].join("\n");
  },
};
