import { GUARDRAILS } from "@aporia/core/generated";
import { z } from "zod";
import { THREAD_STATES } from "../../domain/thread/thread.js";

const HTTPS_PREFIX = /^https:\/\//u;

export const MAX_PIN_NAME_LENGTH = 60;

export const PROVIDER_KINDS = ["anthropic", "openai", "google", "deepgram", "elevenlabs", "custom"] as const;

export const threadParamsSchema = z.object({ threadId: z.string().min(1) });
export const sessionParamsSchema = z.object({ sessionId: z.string().min(1) });
export const momentParamsSchema = z.object({ sessionId: z.string().min(1), momentId: z.string().min(1) });

export const listThreadsQuerySchema = z.object({ state: z.enum(THREAD_STATES).optional() });

export const createThreadBodySchema = z.object({
  goal: z.string().trim().min(1).max(GUARDRAILS.input.maxChars.goal),
  lang: z.string().min(2).max(35).optional(),
});

/** The body is optional: pinning without a name keeps the moment's own title. */
export const pinMomentBodySchema = z.object({ name: z.string().trim().max(MAX_PIN_NAME_LENGTH).optional() }).optional();

export const eraseBodySchema = z.discriminatedUnion("scope", [
  z.object({ scope: z.literal("account") }),
  z.object({ scope: z.literal("thread"), threadId: z.uuid() }),
]);

export const providerBodySchema = z.object({
  provider: z.enum(PROVIDER_KINDS),
  apiKey: z.string().min(1),
  baseUrl: z.string().regex(HTTPS_PREFIX, "baseUrl must start with https://").pipe(z.url()).optional(),
});

export const startSessionResponseSchema = z.object({ sessionId: z.string(), streamUrl: z.string() });
