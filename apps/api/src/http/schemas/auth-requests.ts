// Path and query schemas for the auth routes. Request bodies use the generated contract schemas directly.
import { z } from "zod";

export const oauthParamsSchema = z.object({ provider: z.enum(["google", "github"]) });

/** Same-origin path only. The application layer's `sanitizeNext` enforces the same rule again on the sealed value. */
export const oauthStartQuerySchema = z.object({
  next: z
    .string()
    .regex(/^\/(?![/\\])/u)
    .optional(),
});

export const oauthCallbackQuerySchema = z.object({
  code: z.string().optional(),
  state: z.string().optional(),
  error: z.string().optional(),
});

export const tokenIdQuerySchema = z.object({ id: z.uuid() });
