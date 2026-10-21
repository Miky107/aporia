/** Speech ports (SPEC-16). Adapters are HTTP clients; the application layer never sees a vendor SDK or a URL. */

/** Owned bytes (not a view over a SharedArrayBuffer), so they can be a Blob or a Response body. */
export type AudioBytes = Uint8Array<ArrayBuffer>;

export interface TranscribeInput {
  readonly audio: AudioBytes;
  /** Bare media type without parameters, already checked against the allow-list. */
  readonly mimeType: string;
  /** BCP-47 language of the learner. */
  readonly lang: string;
}

export interface Transcription {
  readonly text: string;
  /** Language the engine detected, when it reports one. */
  readonly language: string | null;
}

export interface SynthesizeInput {
  readonly text: string;
  readonly lang: string;
}

export interface SynthesizedSpeech {
  readonly audio: AudioBytes;
  readonly mimeType: string;
}

export interface SpeechToText {
  transcribe(input: TranscribeInput): Promise<Transcription>;
}

export interface TextToSpeech {
  synthesize(input: SynthesizeInput): Promise<SynthesizedSpeech>;
}

export interface SpeechPort {
  readonly stt: SpeechToText;
  readonly tts: TextToSpeech;
}

/**
 * Raised by adapters. Only `reason` reaches the client; the message stays in the logs.
 * - unavailable: no engine configured, connection refused, or the engine answered 5xx
 * - timeout: the engine did not answer within the adapter deadline
 * - rejected: the engine refused this input (4xx), for example an unsupported audio container
 */
export class SpeechError extends Error {
  readonly reason: "unavailable" | "timeout" | "rejected";

  constructor(reason: "unavailable" | "timeout" | "rejected", message: string) {
    super(message);
    this.name = "SpeechError";
    this.reason = reason;
  }
}
