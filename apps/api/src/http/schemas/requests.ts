import {
  GUARDRAILS,
  PROVIDER_ALIASES,
  PROVIDER_IDS,
  type RegisteredProviderId,
} from "@aporia/core/generated";
import { z } from "zod";
import { THREAD_MODES, THREAD_STATES, THREAD_TITLE_MAX } from "../../domain/thread/thread.js";

const HTTP_URL_PREFIX = /^https?:\/\//u;

export const MAX_PIN_NAME_LENGTH = 60;

const isRegisteredId = (value: unknown): value is RegisteredProviderId =>
  typeof value === "string" && (PROVIDER_IDS as readonly string[]).includes(value);

/** Ids a learner may store under: the registry's, and the legacy aliases (`custom`), which are stored as their registry id. */
const WRITABLE_PROVIDERS: readonly string[] = [...PROVIDER_IDS, ...Object.keys(PROVIDER_ALIASES)];

/** A path names a registry id only: a legacy alias such as `custom` never names a connection or a sign-in. */
export const providerParamsSchema = z.object({
  provider: z.custom<RegisteredProviderId>(isRegisteredId, "unknown provider"),
});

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

/**
 * A partial thread update: a title, a language and/or a stance (ADR-024, ADR-035). `auto` hands the stance back to the
 * tutor's reading. Unknown keys are refused, as the contract says.
 */
export const patchThreadBodySchema = z
  .strictObject({
    title: z.string().trim().min(1).max(THREAD_TITLE_MAX).optional(),
    lang: z.string().max(35).regex(THREAD_LANG_TAG).optional(),
    mode: z.enum([...THREAD_MODES, "auto"]).optional(),
  })
  .refine(
    (patch) => patch.title !== undefined || patch.lang !== undefined || patch.mode !== undefined,
    "a thread patch needs a title, a lang or a mode",
  );

/** The body is optional: pinning without a name keeps the moment's own title. */
export const pinMomentBodySchema = z
  .object({ name: z.string().trim().max(MAX_PIN_NAME_LENGTH).optional() })
  .optional();

/** The learner's answer to a review prompt, in their own words. Interpreted server side. */
export const reviewAnswerBodySchema = z.object({ answer: z.string().trim().min(1).max(2000) });

export const challengeParamsSchema = z.object({ challengeId: z.uuid() });

export const sandboxParamsSchema = z.object({ sandboxRef: z.uuid() });

/** Why the frame could not draw a slow layer, in plain words. */
export const sandboxGapBodySchema = z.object({ reason: z.string().trim().min(1).max(300) });

/** `input` says whether the attempt was typed or dictated; dictation is transcribed before it is sent. */
export const challengeAttemptBodySchema = z.object({
  answer: z.string().trim().min(1).max(2000),
  input: z.enum(["text", "voice"]).optional(),
});

export const eraseBodySchema = z.discriminatedUnion("scope", [
  z.object({ scope: z.literal("account") }),
  z.object({ scope: z.literal("thread"), threadId: z.uuid() }),
]);

/** A key is optional: a provider that runs without one (a local model server) is stored with none. */
export const providerBodySchema = z.object({
  provider: z.custom<string>(
    (value) => typeof value === "string" && WRITABLE_PROVIDERS.includes(value),
    "unknown provider",
  ),
  apiKey: z.string().min(1).optional(),
  baseUrl: z
    .string()
    .regex(HTTP_URL_PREFIX, "baseUrl must start with http:// or https://")
    .pipe(z.url())
    .optional(),
});

export const startSessionResponseSchema = z.object({
  sessionId: z.string(),
  streamUrl: z.string(),
});
