// TODO(contracts): replace with generated (openapi.yaml PUT /settings/providers)
import { z } from "zod";

export const providerBodySchema = z.object({
  provider: z.enum(["anthropic", "openai", "google", "deepgram", "elevenlabs", "custom"]),
  apiKey: z.string().min(1),
  baseUrl: z.url().optional(),
});
