import { GUARDRAILS } from "@aporia/core/generated";
import { z } from "zod";
import { THREAD_STATES, THREAD_TITLE_MAX } from "../../domain/thread/thread.js";

const HTTPS_PREFIX = /^https:\/\//u;

export const MAX_PIN_NAME_LENGTH = 60;

export const PROVIDER_KINDS = [
  "anthropic",
  "openai",
  "google",
  "deepgram",
  "elevenlabs",
  "custom",
] as const;

export const threadParamsSchema = z.object({ threadId: z.string().min(1) });
export const sessionParamsSchema = z.object({ sessionId: z.string().min(1) });
export const momentParamsSchema = z.object({
  sessionId: z.string().min(1),
  momentId: z.string().min(1),
});
export const reviewItemParamsSchema = z.object({ itemId: z.string().min(1) });

export const listThreadsQuerySchema = z.object({ state: z.enum(THREAD_STATES).optional() });

/** `q` is required and non-blank. The 200 bound matches the db search limit on query length. */
export const threadSearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(200),
  state: z.enum(THREAD_STATES).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

/** Keyset paging shared by the notebook, the moment list and the review list. Bounds are checked by the services too. */
export const pageQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  cursor: z.string().min(1).max(512).optional(),
});

export const createThreadBodySchema = z.object({
  goal: z.string().trim().min(1).max(GUARDRAILS.input.maxChars.goal),
  lang: z.string().min(2).max(35).optional(),
});

const THREAD_LANG_TAG = /^[a-z]{2,3}(-[A-Za-z0-9]{1,8})*$/u;

/** A partial thread update: a title, a language, or both (ADR-024). Unknown keys are refused, as the contract says. */
export const patchThreadBodySchema = z
  .strictObject({
    title: z.string().trim().min(1).max(THREAD_TITLE_MAX).optional(),
    lang: z.string().max(35).regex(THREAD_LANG_TAG).optional(),
  })
  .refine(
    (patch) => patch.title !== undefined || patch.lang !== undefined,
    "a thread patch needs a title or a lang",
  );

/** The body is optional: pinning without a name keeps the moment's own title. */
export const pinMomentBodySchema = z
  .object({ name: z.string().trim().max(MAX_PIN_NAME_LENGTH).optional() })
  .optional();

/** The learner's answer to a review prompt, in their own words. Interpreted server side. */
export const reviewAnswerBodySchema = z.object({ answer: z.string().trim().min(1).max(2000) });

export const eraseBodySchema = z.discriminatedUnion("scope", [
  z.object({ scope: z.literal("account") }),
  z.object({ scope: z.literal("thread"), threadId: z.uuid() }),
]);

export const providerBodySchema = z.object({
  provider: z.enum(PROVIDER_KINDS),
  apiKey: z.string().min(1),
  baseUrl: z
    .string()
    .regex(HTTPS_PREFIX, "baseUrl must start with https://")
    .pipe(z.url())
    .optional(),
});

export const startSessionResponseSchema = z.object({
  sessionId: z.string(),
  streamUrl: z.string(),
});
