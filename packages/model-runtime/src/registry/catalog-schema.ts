import { z } from "zod";
import { CAPABILITIES } from "../domain/capabilities.js";

/** Integer micro-USD per 1M tokens (contract unit). */
const price = z.number().int().nonnegative().nullable();

export const PricingSchema = z.strictObject({
  currency: z.literal("USD"),
  inputPerMTok: price,
  outputPerMTok: price,
  cacheReadPerMTok: price,
  cacheWritePerMTok: price,
});

export const FeaturesSchema = z.strictObject({
  structuredOutput: z.strictObject({ jsonSchema: z.enum(["none", "loose", "strict"]), jsonObject: z.boolean() }),
  tools: z.strictObject({ calling: z.boolean(), forcedChoice: z.boolean() }),
  reasoning: z.strictObject({
    mode: z.enum(["none", "optional", "default-on"]),
    controllable: z.boolean(),
    format: z.enum(["channel", "inline-think-tags"]),
  }),
  promptCache: z.strictObject({
    kind: z.enum(["none", "explicit-markers", "automatic"]),
    maxMarkers: z.number().int().nonnegative(),
    minPrefixTokens: z.number().int().nonnegative(),
  }),
  streaming: z.strictObject({ usageInStream: z.boolean() }),
  maxOutputTokens: z.number().int().positive(),
  p50FirstTokenMs: z.number().int().nonnegative(),
  reasoningAllowance: z.number().int().nonnegative().default(0),
});

export const ModelEntrySchema = z.strictObject({
  id: z.string().min(1),
  provider: z.string().min(1),
  providerModelId: z.string().min(1),
  capabilities: z.array(z.enum(CAPABILITIES)),
  costTier: z.enum(["economy", "intermediate", "advanced"]),
  contextWindow: z.number().int().positive(),
  privacy: z.enum(["cloud", "local", "zdr"]),
  profiles: z.array(z.string()).optional(),
  features: FeaturesSchema,
  pricing: PricingSchema,
});

export const ProviderEntrySchema = z.looseObject({
  adapter: z.string().min(1),
  package: z.string().optional(),
  baseUrl: z.string().optional(),
  baseUrlDefault: z.string().optional(),
  options: z.record(z.string(), z.unknown()).optional(),
});

const profileLists = z.record(z.string(), z.array(z.string()));

/** Latency scale of a profile that declares none: deadlines and turn limits run as authored. */
export const DEFAULT_TIMEOUT_SCALE = 1;

/** Schema of the injected model catalog; codegen reuses it to emit `ModelCatalog` from `models.yaml`. */
export const ModelCatalogSchema = z.strictObject({
  providers: z.record(z.string(), ProviderEntrySchema),
  tiers: z.strictObject({ economy: profileLists.optional(), intermediate: profileLists.optional(), advanced: profileLists.optional() }),
  models: z.array(ModelEntrySchema),
  /** Multiplies every per-task deadline and turn limit of the selected profile. */
  timeoutScale: z.number().positive().default(DEFAULT_TIMEOUT_SCALE),
});

export type ModelCatalog = z.infer<typeof ModelCatalogSchema>;
export type ModelCatalogInput = z.input<typeof ModelCatalogSchema>;
export type ModelEntry = z.infer<typeof ModelEntrySchema>;
export type Pricing = z.infer<typeof PricingSchema>;
