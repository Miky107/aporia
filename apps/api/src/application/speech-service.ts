import { invalid } from "../domain/errors.js";
import type { Logger } from "../ports/observability.js";
import type { AudioBytes, SpeechPort, SynthesizedSpeech, Transcription } from "../ports/speech.js";

export interface SpeechLimits {
  readonly maxAudioBytes: number;
  readonly maxTtsChars: number;
  /** Bare media types accepted for transcription. */
  readonly audioTypes: readonly string[];
}

export interface TranscribeCommand {
  readonly audio: AudioBytes;
  readonly mimeType: string;
  readonly lang: string;
}

export interface SynthesizeCommand {
  readonly text: string;
  readonly lang: string;
}

export const LATENCY_STAGES = ["capture", "stt", "first_token", "first_audio"] as const;
export type LatencyStage = (typeof LATENCY_STAGES)[number];

export interface LatencySample {
  readonly stage: LatencyStage;
  readonly ms: number;
  readonly turnId?: string | undefined;
}

export interface SpeechService {
  readonly limits: SpeechLimits;
  transcribe(command: TranscribeCommand): Promise<Transcription>;
  synthesize(command: SynthesizeCommand): Promise<SynthesizedSpeech>;
  /** Logs client-measured voice latency. Log only; the metrics sink is an integration TODO. */
  reportLatency(samples: readonly LatencySample[]): void;
}

export interface SpeechServiceDeps {
  readonly speech: SpeechPort;
  readonly limits: SpeechLimits;
  readonly logger: Logger;
}

/**
 * Speech use cases. Checks what the engines must not receive (empty or oversized input, unlisted audio types)
 * and logs sizes and durations only, never transcripts or synthesized text (learner speech is personal data).
 */
export function createSpeechService(deps: SpeechServiceDeps): SpeechService {
  const { speech, limits, logger } = deps;
  return {
    limits,
    transcribe: async (command) => {
      if (command.audio.byteLength === 0) throw invalid("audio is empty");
      if (!limits.audioTypes.includes(command.mimeType))
        throw invalid(`unsupported audio type ${command.mimeType}`);
      const started = performance.now();
      const result = await speech.stt.transcribe(command);
      logger.debug(
        {
          bytes: command.audio.byteLength,
          lang: command.lang,
          durationMs: Math.round(performance.now() - started),
          chars: result.text.length,
        },
        "speech transcribed",
      );
      return result;
    },
    synthesize: async (command) => {
      const text = command.text.trim();
      if (text === "") throw invalid("text is empty");
      if (text.length > limits.maxTtsChars)
        throw invalid(`text exceeds ${String(limits.maxTtsChars)} characters`);
      const started = performance.now();
      const result = await speech.tts.synthesize({ text, lang: command.lang });
      logger.debug(
        {
          chars: text.length,
          lang: command.lang,
          durationMs: Math.round(performance.now() - started),
          bytes: result.audio.byteLength,
        },
        "speech synthesized",
      );
      return result;
    },
    reportLatency: (samples) => {
      for (const sample of samples) {
        logger.info(
          { stage: sample.stage, ms: sample.ms, turnId: sample.turnId ?? null },
          "voice latency",
        );
      }
    },
  };
}
