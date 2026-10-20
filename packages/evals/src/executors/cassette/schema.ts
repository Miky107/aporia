import { z } from "zod";

/** Meta fields a cassette may carry: an allowlist, so nothing else a provider reports is ever persisted. */
export const CassetteMetaSchema = z.object({
  providerProfile: z.string(),
  modelId: z.string(),
  promptVersion: z.number().nullable(),
  templateHash: z.string().nullable(),
  structuredTier: z.string().nullable(),
  repaired: z.boolean(),
  usage: z.object({ inputTokens: z.number(), outputTokens: z.number() }),
  costMicroUsd: z.number(),
  latencyMs: z.number(),
  ttftMs: z.number().nullable(),
});

export const CassetteSchema = z.object({
  version: z.literal(1),
  /** Hash of the (task, input, context) the outcome answers; a changed case makes the cassette stale. */
  key: z.string(),
  task: z.string(),
  caseId: z.string(),
  output: z.unknown(),
  meta: CassetteMetaSchema,
});

export type Cassette = z.infer<typeof CassetteSchema>;
