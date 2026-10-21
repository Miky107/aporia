import { GUARDRAILS } from "@aporia/core/generated";
import type { AppConfig } from "../config.js";
import { createSpeechPort } from "../infrastructure/speech/index.js";
import type { SpeechPort } from "../ports/speech.js";

/** Audio limits come from policy; engines come from configuration. Missing engines answer per request. */
export const SPEECH_LIMITS = {
  maxAudioBytes: GUARDRAILS.speech.maxAudioBytes,
  maxTtsChars: GUARDRAILS.speech.maxTtsChars,
  audioTypes: GUARDRAILS.speech.audioTypes,
};

export function buildSpeech(config: AppConfig, override: SpeechPort | undefined): SpeechPort {
  if (override !== undefined) return override;
  return createSpeechPort({
    ...(config.APORIA_STT_BASE_URL === undefined ? {} : { sttBaseUrl: config.APORIA_STT_BASE_URL }),
    sttModel: config.APORIA_STT_MODEL,
    ttsEndpoints: config.ttsEndpoints,
    timeoutMs: config.APORIA_SPEECH_TIMEOUT_MS,
  });
}
