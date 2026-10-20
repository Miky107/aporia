import { z } from "zod";

export const STRUCTURED_STRATEGIES = ["json-schema-strict", "forced-tool", "json-schema", "json-object", "prompted"] as const;
export const PRIVACY = ["local", "cloud", "zdr"] as const;

const micro = z.number().int().nonnegative();

const PricingSchema = z.strictObject({ input: micro, output: micro, cachedInput: micro, cacheWrite: micro, verified: z.boolean(), verifiedAt: z.iso.date().optional(), source: z.url().optional() }).refine(
  (p) => !p.verified || (p.verifiedAt !== undefined && p.source !== undefined),
  { message: "verified pricing needs verifiedAt and source" },
);

export const ModelSchema = z.strictObject({
  id: z.string().min(1),
  provider: z.string().min(1),
  providerModelId: z.string().min(1),
  tier: z.string().min(1),
  capabilities: z.array(z.string().min(1)).min(1),
  contextWindow: z.number().int().positive(),
  maxOutput: z.number().int().positive(),
  structuredOutput: z.array(z.enum(STRUCTURED_STRATEGIES)).min(1),
  reasoning: z.strictObject({
    control: z.enum(["none", "effort", "budget", "toggle"]),
    /** Extra output tokens to budget for reasoning the model does by default. */
    allowance: z.number().int().nonnegative(),
    outputFormat: z.enum(["none", "channel", "inline-think-tags"]),
  }),
  promptCache: z.strictObject({
    kind: z.enum(["none", "explicit-markers", "automatic"]),
    maxMarkers: z.number().int().nonnegative(),
    minPrefixTokens: z.number().int().nonnegative(),
  }),
  latency: z.strictObject({ p50FirstTokenMs: z.number().int().positive() }),
  privacy: z.enum(PRIVACY),
  streaming: z.strictObject({ supported: z.boolean(), usageInStream: z.boolean() }),
  tools: z.boolean(),
  pricing: PricingSchema.nullable(),
});

const ProfileSchema = z.strictObject({
  allowPrivacy: z.array(z.enum(PRIVACY)).min(1),
  providers: z.record(z.string(), z.strictObject({ baseUrl: z.url(), apiKeyEnv: z.string().optional() })).optional(),
  /** Multiplies every per-task deadline and turn limit of the profile; absent = 1. */
  latency: z.strictObject({ timeoutScale: z.number().positive().max(20) }).optional(),
  tiers: z.record(z.string(), z.array(z.string().min(1)).min(1)),
});

export const ModelsDocSchema = z.strictObject({
  version: z.literal(2),
  providers: z.record(z.string(), z.strictObject({ apiKeyEnv: z.string().optional(), baseUrlRequired: z.boolean().optional() })),
  tiers: z.record(z.string(), z.strictObject({ degradesTo: z.string().nullable() })),
  profiles: z.record(z.string(), ProfileSchema),
  models: z.array(ModelSchema).min(1),
  audio: z.array(z.strictObject({ id: z.string(), provider: z.string(), kind: z.enum(["transcription", "synthesis"]), privacy: z.enum(PRIVACY) })).default([]),
});

export type ModelsDoc = z.infer<typeof ModelsDocSchema>;
export type ModelDef = z.infer<typeof ModelSchema>;
