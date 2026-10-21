// Ports of the voice engine (ADR-022, SPEC-16). The machine sees only these shapes; adapters
// (server, browser, microphone) live beside this file and are injected through the machine input.

export type VoiceErrorReason =
  "denied" | "unsupported" | "unavailable" | "timeout" | "rejected" | "limited";

export class VoiceError extends Error {
  readonly reason: VoiceErrorReason;

  constructor(reason: VoiceErrorReason, message: string) {
    super(message);
    this.name = "VoiceError";
    this.reason = reason;
  }
}

/** Captured speech as a WAV file (16 kHz mono PCM16). */
export type AudioBytes = Uint8Array<ArrayBuffer>;

/** Stages the client reports to POST /speech/latency. */
export type LatencyStage = "capture" | "stt" | "first_token" | "first_audio";

export interface Transcript {
  readonly text: string;
  /** Language the engine detected; null when it did not say. */
  readonly language: string | null;
}

export interface SpeechToText {
  transcribe(input: { readonly audio: AudioBytes; readonly lang: string }): Promise<Transcript>;
}

export interface TextToSpeech {
  /**
   * Plays one sentence. Resolves when playback ends or the signal aborts (barge-in).
   * `onStart` fires once audio actually starts, which is what first_audio measures.
   */
  speak(
    input: { readonly text: string; readonly lang: string },
    signal: AbortSignal,
    onStart: () => void,
  ): Promise<void>;
}

/** What a listener reports. Audio-based listeners send SPEECH_START and AUDIO; transcript-based ones send TRANSCRIPT. */
export type ListenerEvent =
  | { readonly type: "SPEECH_START" }
  | { readonly type: "AUDIO"; readonly audio: AudioBytes; readonly captureMs: number }
  | { readonly type: "TRANSCRIPT"; readonly text: string; readonly confidence?: number | undefined }
  | { readonly type: "LISTENER_FAILED"; readonly reason: VoiceErrorReason };

export interface ListenerSession {
  /** Releases the microphone or recognizer. */
  stop(): void;
  /** True while the tutor's audio plays, so the listener can ignore its own echo. */
  setPlaying(playing: boolean): void;
}

export interface VoiceListener {
  start(lang: string, emit: (event: ListenerEvent) => void): ListenerSession;
}
