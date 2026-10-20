// TODO(contracts): replace with generated
// Request and response shapes for the OpenAPI paths used in Phase 0 (contracts/openapi.yaml).
import { z } from "zod";

export const THREAD_STATES = ["active", "paused", "closed", "archived"] as const;
export const THREAD_MODES = ["learn", "practice", "studio", "research", "debug"] as const;

export const threadSchema = z.looseObject({
  id: z.uuid(),
  title: z.string().max(80),
  mode: z.enum(THREAD_MODES),
  state: z.enum(THREAD_STATES),
  createdAt: z.iso.datetime({ offset: true }),
});

export const createThreadRequestSchema = z.object({
  goal: z.string().min(1).max(4000),
  lang: z.string().optional(),
});

export const createSessionResponseSchema = z.object({
  sessionId: z.uuid(),
  // OpenAPI says format uri; relative values are resolved against the page origin by the client.
  streamUrl: z.string().min(1),
});

export const gestureSchema = z.object({
  kind: z.enum(["control_change", "stroke"]),
  param: z.string().optional(),
  value: z.unknown().optional(),
  polyline: z.array(z.tuple([z.number(), z.number()])).optional(),
});

export const utteranceRequestSchema = z.object({
  clientSeq: z.int().min(0),
  modality: z.enum(["text", "voice", "gesture"]),
  text: z.string().max(4000).optional(),
  lang: z.string(),
  fromMomentId: z.uuid().nullish(),
  gesture: gestureSchema.optional(),
});

export type Thread = z.infer<typeof threadSchema>;
export type CreateThreadRequest = z.infer<typeof createThreadRequestSchema>;
export type CreateSessionResponse = z.infer<typeof createSessionResponseSchema>;
export type UtteranceRequest = z.infer<typeof utteranceRequestSchema>;
