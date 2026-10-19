// TODO(contracts): replace with generated (openapi.yaml /threads/{threadId}/sessions)
import { z } from "zod";
import { uuidSchema } from "./common.js";

export const startSessionResponseSchema = z.object({
  sessionId: uuidSchema,
  streamUrl: z.url(),
});
