import { INTERPRETATION_THRESHOLDS, POLICIES } from "@aporia/core/generated";
import type { Interpretation, Utterance } from "@aporia/core/generated";

export type Reading = "accept" | "reflect" | "clarify";

const voicePolicy = POLICIES.find((p) => p.id === "voice.low_confidence_span");
const VOICE_DELTA = typeof voicePolicy?.then["confidenceDelta"] === "number" ? voicePolicy.then["confidenceDelta"] : 0;
const VOICE_FLOOR = 0.6;

/** voice.low_confidence_span: a shaky transcript lowers trust in the reading. */
export function adjustedConfidence(interpretation: Interpretation, utterance: Utterance): number {
  const stt = utterance.voice?.sttConfidence;
  const shaky = utterance.modality === "voice" && stt !== undefined && stt < VOICE_FLOOR;
  return Math.max(0, Math.min(1, interpretation.confidence + (shaky ? VOICE_DELTA : 0)));
}

/** Clarify is bounded by `maxClarifications`; past it, a doubtful reading is reflected back instead. */
export function readingOf(confidence: number, needsClarification: boolean, clarifications: number): Reading {
  const t = INTERPRETATION_THRESHOLDS;
  const canAsk = clarifications < t.maxClarifications;
  if ((needsClarification || confidence < t.clarifyBelow) && canAsk) return "clarify";
  if (confidence >= t.acceptAt && !needsClarification) return "accept";
  return "reflect";
}
