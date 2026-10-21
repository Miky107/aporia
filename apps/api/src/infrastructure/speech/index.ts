import {
  SpeechError,
  type SpeechPort,
  type SpeechToText,
  type TextToSpeech,
} from "../../ports/speech.js";
import type { FetchLike } from "./engine-http.js";
import { createOpenAiCompatibleStt } from "./openai-compatible-stt.js";
import { createPiperTts } from "./piper-tts.js";

export interface SpeechEngineConfig {
  /** Undefined means no speech-to-text engine is deployed; transcription answers "unavailable". */
  readonly sttBaseUrl?: string;
  readonly sttModel: string;
  /** Language tag or primary subtag to Piper server URL. Empty means no synthesis engine is deployed. */
  readonly ttsEndpoints: Readonly<Record<string, string>>;
  readonly timeoutMs: number;
}

function unconfiguredStt(): SpeechToText {
  return {
    transcribe: () =>
      Promise.reject(new SpeechError("unavailable", "no speech-to-text engine configured")),
  };
}

function unconfiguredTts(): TextToSpeech {
  return {
    synthesize: () =>
      Promise.reject(new SpeechError("unavailable", "no speech synthesis engine configured")),
  };
}

/** Builds the speech port from configuration. Missing engines fail per request, so the rest of the API still starts. */
export function createSpeechPort(config: SpeechEngineConfig, fetchImpl?: FetchLike): SpeechPort {
  const stt =
    config.sttBaseUrl === undefined
      ? unconfiguredStt()
      : createOpenAiCompatibleStt({
          baseUrl: config.sttBaseUrl,
          model: config.sttModel,
          timeoutMs: config.timeoutMs,
          ...(fetchImpl === undefined ? {} : { fetch: fetchImpl }),
        });
  const tts =
    Object.keys(config.ttsEndpoints).length === 0
      ? unconfiguredTts()
      : createPiperTts({
          endpoints: config.ttsEndpoints,
          timeoutMs: config.timeoutMs,
          ...(fetchImpl === undefined ? {} : { fetch: fetchImpl }),
        });
  return { stt, tts };
}
