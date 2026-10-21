import type {
  SessionEvent,
  SessionEventName,
  SessionEventPayload,
} from "../features/session/contracts";
import { makeMoment, MOMENT_ID, NOW, envelope, TURN_ID } from "./fixtures";

/**
 * One valid payload per session event name. The mapped type fails the typecheck when a new
 * event name is added to the contract without a sample here.
 */
export const SAMPLES: { readonly [N in SessionEventName]: SessionEventPayload<N> } = {
  "tutor.delta": { text: "Hola." },
  "tutor.interrupted": { spokenUntil: 3 },
  "tutor.fallback": { strategy: "text_only", reason: "provider_down" },
  "turn.completed": { awaiting: "learner", reason: "done", degraded: false },
  "safety.escalated": { category: "harmful" },
  "guard.flagged": { guardId: "OUT-01", verdict: "pass" },
  "moment.created": makeMoment(MOMENT_ID, 1, "Figura"),
  "moment.patch": { momentId: MOMENT_ID, patchSeq: 0, ops: [], final: true },
  "moment.slow_ready": { momentId: MOMENT_ID, sandboxRef: "sbx-1" },
  "scene.degraded": { momentId: MOMENT_ID, reason: "render_timeout", fallback: "text_turn" },
  "scene.invalid": { momentId: MOMENT_ID, errors: ["bad"] },
  "catalog.gap": { concept: "fracciones", wanted: "visual" },
  "annotation.add": { momentId: MOMENT_ID, layer: {} },
  "interpretation.made": {
    utteranceId: "u-1",
    intent: "justification",
    confidence: 0.9,
    needsClarification: false,
  },
  "thread.mode_changed": {
    mode: "practice",
    previous: "learn",
    source: "inferred",
    confidence: 0.8,
  },
  "memory.recalled": { nodeIds: ["kn-1"], summary: "Antes viste fracciones." },
  "review.pending": { question: "¿Repasamos?" },
  "evidence.recorded": {
    kcIds: ["kc-1"],
    kind: "solve",
    outcome: "consistent",
    weight: 0.5,
    confidence: 0.8,
    helpLevel: 0,
    itemHash: "h1",
    verifier: "engine",
    momentId: MOMENT_ID,
  },
  "misconception.detected": {
    misconceptionId: "m-1",
    conceptId: "c-1",
    confidence: 0.7,
    claimRef: "claim-1",
  },
  "misconception.repaired": { misconceptionId: "m-1", evidenceIds: ["e-1"] },
  "graph.linked": { nodeId: "n-1", aiInvocationId: "ai-1", edges: [] },
  "moment.unpin": { momentId: MOMENT_ID },
  "progress.updated": { knId: "kn-1", state: "introduced", previousState: "not_introduced" },
  "system.tick": { now: NOW },
  "voice.degraded": { reason: "offline" },
  "job.completed": { jobId: "job-1", kind: "render", status: "ok" },
};

/** Builds a session event with the shared envelope; `turnId` defaults to the fixture turn. */
export function eventFor<N extends SessionEventName>(
  name: N,
  payload: SessionEventPayload<N>,
  seq: number,
  turnId: string = TURN_ID,
): SessionEvent {
  return { name, payload, ...envelope(seq, turnId) } as SessionEvent;
}

/** A moment.created event for a figure; the moment id defaults to the fixture id. */
export function createdEvent(
  seq: number,
  momentId: string = MOMENT_ID,
  turnId: string = TURN_ID,
): SessionEvent {
  return eventFor(
    "moment.created",
    makeMoment(momentId, seq, `Figura ${String(seq)}`),
    seq,
    turnId,
  );
}
