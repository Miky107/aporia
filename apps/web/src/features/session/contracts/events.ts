// TODO(contracts): replace with generated
// Server-to-client events of channel session-stream (contracts/asyncapi.yaml, ADR-004, ADR-018).
// Each SSE message carries the envelope (schemaVersion, seq, turnId, ts) plus its payload.
import { z } from "zod";

import { THREAD_MODES } from "./http";
import { momentSchema } from "./moment";

export const envelopeSchema = z.object({
  schemaVersion: z.literal("1"),
  seq: z.int().min(0),
  turnId: z.string(),
  ts: z.iso.datetime({ offset: true }),
});

/** Events the server may emit outside any turn (a manual mode PATCH); their envelope has no turnId. */
export const TURNLESS_EVENT_NAMES = ["thread.mode_changed"] as const;
export type TurnlessEventName = (typeof TURNLESS_EVENT_NAMES)[number];

export const turnlessEnvelopeSchema = envelopeSchema.extend({ turnId: z.string().optional() });

/** The envelope schema for one event name: turnId is optional only for turnless events. */
export function envelopeSchemaFor(
  name: string,
): typeof envelopeSchema | typeof turnlessEnvelopeSchema {
  return (TURNLESS_EVENT_NAMES as readonly string[]).includes(name)
    ? turnlessEnvelopeSchema
    : envelopeSchema;
}

const knowledgeState = z.enum([
  "not_introduced",
  "introduced",
  "practiced",
  "demonstrated",
  "consolidated",
  "needs_review",
]);

const tutorDeltaPayload = z.object({
  text: z.string(),
  momentRef: z.string().optional(),
});

const momentPatchPayload = z.object({
  momentId: z.uuid(),
  patchSeq: z.int().min(0),
  ops: z.array(z.looseObject({})),
  final: z.boolean().optional(),
});

const interpretationPayload = z.looseObject({
  utteranceId: z.string(),
  intent: z.enum([
    "prediction",
    "justification",
    "question",
    "request_hint",
    "navigate_moment",
    "meta",
    "off_topic",
    "unclear",
  ]),
  confidence: z.number().min(0).max(1),
  needsClarification: z.boolean(),
  clarificationHint: z.string().optional(),
});

/** Payload schema per SSE event name. Keys are the wire names; do not rename. */
export const sessionEventPayloadSchemas = {
  "tutor.delta": tutorDeltaPayload,
  "tutor.interrupted": z.object({ spokenUntil: z.int().min(0) }),
  "tutor.fallback": z.object({
    strategy: z.string(),
    reason: z.enum(["provider_down", "invalid_output", "budget", "guard"]),
  }),
  "turn.completed": z.object({
    awaiting: z.enum(["learner", "none"]),
    move: z.string().optional(),
    reason: z.enum(["done", "fallback", "aborted", "superseded"]),
    degraded: z.boolean(),
    evidenceOnly: z.boolean().optional(),
  }),
  "safety.escalated": z.object({ category: z.enum(["self_harm", "harmful"]) }),
  "guard.flagged": z.object({
    guardId: z.string().regex(/^(IN|OUT|TL)-[0-9]{2}$/),
    verdict: z.enum(["pass", "flag", "repair", "block"]),
  }),
  "moment.created": momentSchema,
  "moment.patch": momentPatchPayload,
  "moment.slow_ready": z.object({ momentId: z.string(), sandboxRef: z.string() }),
  "scene.degraded": z.object({
    momentId: z.string(),
    reason: z.string(),
    fallback: z.enum(["degraded_scene", "previous_moment", "text_turn"]),
  }),
  "scene.invalid": z.object({ momentId: z.string(), errors: z.array(z.string()) }),
  "catalog.gap": z.object({ concept: z.string(), wanted: z.string() }),
  "annotation.add": z.object({
    momentId: z.string(),
    layer: z.record(z.string(), z.unknown()),
  }),
  "interpretation.made": interpretationPayload,
  // Envelope turnId is optional for this event: a manual mode PATCH emits it outside any turn.
  "thread.mode_changed": z.object({
    mode: z.enum(THREAD_MODES),
    previous: z.enum(THREAD_MODES).optional(),
    source: z.enum(["inferred", "person"]),
    confidence: z.number().min(0).max(1).optional(),
  }),
  "memory.recalled": z.object({
    nodeIds: z.array(z.string()),
    summary: z.string(),
    fromThreadId: z.string().optional(),
  }),
  "review.pending": z.object({
    knId: z.string().optional(),
    hypothesisId: z.string().optional(),
    question: z.string(),
  }),
  "evidence.recorded": z.object({
    kcIds: z.array(z.string()).min(1),
    kind: z.enum(["solve", "interpret", "justify", "transfer", "recall"]),
    outcome: z.enum(["consistent", "partial", "tension", "inconclusive"]),
    weight: z.number().min(0).max(1),
    confidence: z.number().min(0).max(1),
    helpLevel: z.int().min(0).max(4),
    itemHash: z.string(),
    verifier: z.enum(["engine", "rubric", "learner", "human"]),
    momentId: z.string().optional(),
  }),
  "misconception.detected": z.object({
    misconceptionId: z.string(),
    conceptId: z.string(),
    confidence: z.number().min(0).max(1),
    claimRef: z.string(),
  }),
  "misconception.repaired": z.object({
    misconceptionId: z.string(),
    evidenceIds: z.array(z.string()).min(1),
  }),
  "graph.linked": z.object({
    nodeId: z.string(),
    aiInvocationId: z.string(),
    edges: z.array(
      z.object({
        kind: z.string(),
        toId: z.string().optional(),
        toKnId: z.string().optional(),
        confidence: z.number().min(0).max(1),
      }),
    ),
  }),
  "moment.unpin": z.object({ momentId: z.string() }),
  "progress.updated": z.object({
    knId: z.string(),
    state: knowledgeState,
    previousState: knowledgeState,
  }),
  "system.tick": z.object({ now: z.iso.datetime({ offset: true }) }),
  "voice.degraded": z.object({
    reason: z.enum(["tts_timeout", "stt_down", "offline"]),
  }),
  "job.completed": z.object({
    jobId: z.string(),
    kind: z.string(),
    status: z.enum(["ok", "failed"]),
    resultUrl: z.url().optional(),
  }),
} as const;

export type SessionEventName = keyof typeof sessionEventPayloadSchemas;

export type SessionEventPayload<N extends SessionEventName> = z.infer<
  (typeof sessionEventPayloadSchemas)[N]
>;

export type SessionEnvelope = Pick<z.infer<typeof envelopeSchema>, "seq" | "turnId" | "ts">;

/** The envelope of a turnless event: the same fields, turnId possibly absent. */
export type TurnlessEnvelope = Omit<SessionEnvelope, "turnId"> & { readonly turnId?: string };

/** A parsed, typed event. Discriminated on `name`. */
export type SessionEvent = {
  [N in SessionEventName]: (N extends TurnlessEventName ? TurnlessEnvelope : SessionEnvelope) & {
    readonly name: N;
    readonly payload: SessionEventPayload<N>;
  };
}[SessionEventName];
