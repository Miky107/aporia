// TODO(contracts): replace with generated (openapi.yaml /me/*, contracts/schemas/consent.schema.yaml)
import { z } from "zod";
import { isoDateTimeSchema, uuidSchema } from "./common.js";

/** A thread scope must name its thread; the union makes account and thread erasure impossible to confuse. */
export const eraseBodySchema = z.discriminatedUnion("scope", [
  z.object({ scope: z.literal("account") }),
  z.object({ scope: z.literal("thread"), threadId: uuidSchema }),
]);

export const consentResponseSchema = z.object({
  id: uuidSchema,
  kind: z.enum(["data_for_evals", "audio_retention_days", "mcp_server", "provider_without_zdr", "debug_consent"]),
  scope: z.looseObject({}).optional(),
  grantedAt: isoDateTimeSchema,
  revokedAt: isoDateTimeSchema.nullable(),
});

export const consentListResponseSchema = z.array(consentResponseSchema);
