import { z } from "zod";
import { LATENCY_STAGES } from "../../application/speech-service.js";

/** BCP-47 shape only; the allow-list of languages lives in contracts/policies.yaml (guardrails.input.langAllow). */
const LANG_TAG = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/iu;

export const LATENCY_MAX_SAMPLES = 50;
export const LATENCY_MAX_MS = 600_000;

export const transcribeQuerySchema = z.object({ lang: z.string().max(35).regex(LANG_TAG) });

export const synthesisBodySchema = z.object({
  text: z.string().trim().min(1),
  lang: z.string().max(35).regex(LANG_TAG),
});

export const latencyBodySchema = z.object({
  samples: z
    .array(
      z.object({
        stage: z.enum(LATENCY_STAGES),
        ms: z.number().int().min(0).max(LATENCY_MAX_MS),
        turnId: z.string().min(1).max(64).optional(),
      }),
    )
    .min(1)
    .max(LATENCY_MAX_SAMPLES),
});
