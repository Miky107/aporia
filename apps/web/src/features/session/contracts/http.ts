// TODO(contracts): replace with generated
// Request and response shapes for the OpenAPI paths used in Phase 0 (contracts/openapi.yaml).
import { z } from "zod";

export const THREAD_STATES = ["active", "paused", "closed", "archived"] as const;
export const THREAD_MODES = ["learn", "practice", "studio", "research", "debug"] as const;
/** pending: no reading yet; inferred: read from the goal and messages; person: chosen, sticky until handed back. */
export const THREAD_MODE_SOURCES = ["pending", "inferred", "person"] as const;

export const threadSchema = z.looseObject({
  id: z.uuid(),
  title: z.string().max(80),
  mode: z.enum(THREAD_MODES),
  modeSource: z.enum(THREAD_MODE_SOURCES).optional(),
  state: z.enum(THREAD_STATES),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});

export const threadListSchema = z.array(threadSchema);

export const createThreadRequestSchema = z.object({
  goal: z.string().min(1).max(4000),
  lang: z.string().optional(),
});

// The server trims before storing; trimming here too keeps a blank title from leaving the browser.
export const renameThreadRequestSchema = z.object({
  title: z.string().trim().min(1).max(80),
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
  // Voice turns only (ADR-022, SPEC-16). Mirrors the `voice` block of utterance.schema.yaml.
  voice: z
    .object({
      audioRef: z.string().optional(),
      sttConfidence: z.number().min(0).max(1).optional(),
      words: z.array(z.record(z.string(), z.unknown())).optional(),
      interrupted: z.boolean().optional(),
    })
    .optional(),
});

export type Thread = z.infer<typeof threadSchema>;
export type ThreadMode = (typeof THREAD_MODES)[number];
export type ThreadModeSource = (typeof THREAD_MODE_SOURCES)[number];
export type CreateThreadRequest = z.infer<typeof createThreadRequestSchema>;
export type CreateSessionResponse = z.infer<typeof createSessionResponseSchema>;
export type UtteranceRequest = z.infer<typeof utteranceRequestSchema>;
