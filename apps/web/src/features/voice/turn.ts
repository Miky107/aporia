// Builds the utterance body for a voice turn (ADR-022). The transcript comes from the browser
// recognizer or the server STT; the turn is stored like a typed one, with the voice block added.
import type { UtteranceRequest } from "../session/contracts/http";

export interface VoiceTurnInput {
  readonly clientSeq: number;
  readonly text: string;
  readonly lang: string;
  readonly fromMomentId?: string | null | undefined;
  readonly interrupted: boolean;
  /** Recognizer confidence when the engine reports one; omitted otherwise. */
  readonly sttConfidence?: number | undefined;
}

export function buildVoiceUtterance(input: VoiceTurnInput): UtteranceRequest {
  const voice: NonNullable<UtteranceRequest["voice"]> = { interrupted: input.interrupted };
  if (input.sttConfidence !== undefined) {
    voice.sttConfidence = input.sttConfidence;
  }
  return {
    clientSeq: input.clientSeq,
    modality: "voice",
    text: input.text.trim(),
    lang: input.lang,
    fromMomentId: input.fromMomentId ?? null,
    voice,
  };
}
