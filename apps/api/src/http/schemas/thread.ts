// TODO(contracts): replace with generated (contracts/schemas/thread.schema.yaml, openapi.yaml /threads)
import { z } from "zod";
import { THREAD_MODES, THREAD_STATES } from "../../domain/thread/thread.js";
import { isoDateTimeSchema, uuidSchema } from "./common.js";

export const threadStateSchema = z.enum(THREAD_STATES);

export const listThreadsQuerySchema = z.object({
  state: threadStateSchema.optional(),
});

export const createThreadBodySchema = z.object({
  goal: z.string().trim().min(1),
  lang: z.string().min(2).optional(),
});

export const threadResponseSchema = z.object({
  id: uuidSchema,
  title: z.string().max(80),
  mode: z.enum(THREAD_MODES),
  state: threadStateSchema,
  contractId: uuidSchema.nullable(),
  rootGoalNodeId: z.string(),
  lastMomentId: uuidSchema.nullable(),
  experimentArm: z.enum(["aporia", "aporia-chat"]).nullable(),
  createdAt: isoDateTimeSchema,
});

export const threadListResponseSchema = z.array(threadResponseSchema);
