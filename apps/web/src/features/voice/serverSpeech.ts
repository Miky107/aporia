// Server speech adapters (ADR-022, SPEC-16). STT posts one captured WAV per utterance; TTS fetches
// one sentence as audio and hands it to a player. Every request runs under a deadline, and an abort
// from barge-in is not an error. Speech bodies are never logged on the client either.
import { z } from "zod";
import {
  API_BASE_PATH,
  ApiError,
  type FetchLike,
  readProblem,
  sendRequest,
} from "../session/api/http";
import {
  VoiceError,
  type AudioBytes,
  type LatencyStage,
  type SpeechToText,
  type TextToSpeech,
  type VoiceErrorReason,
} from "./ports";

const TRANSCRIBE_TIMEOUT_MS = 12_000;
const SYNTHESIS_TIMEOUT_MS = 12_000;
const LATENCY_MAX_MS = 600_000;

const transcriptionSchema = z.object({
  text: z.string(),
  language: z.string().nullable(),
});

/** Plays one clip. Resolves when it ends or the signal aborts; rejects with a VoiceError on failure. */
export interface AudioPlayer {
  play(clip: Blob, signal: AbortSignal, onStart: () => void): Promise<void>;
}

/** Browser hooks the player needs. Injected so tests run without a media stack. */
export interface AudioPlayerDeps {
  createElement(): HTMLAudioElement;
  createObjectUrl(clip: Blob): string;
  revokeObjectUrl(url: string): void;
}

export interface ServerSpeechOptions {
  readonly fetch?: FetchLike;
  readonly timeoutMs?: number;
}

export interface ServerTtsOptions extends ServerSpeechOptions {
  readonly player: AudioPlayer;
}

export interface LatencySample {
  readonly stage: LatencyStage;
  readonly ms: number;
  readonly turnId?: string | undefined;
}

export interface LatencyReporter {
  report(sample: LatencySample): void;
}

/** Returns a fetch that always carries `signal`, so sendRequest can run under a deadline. */
export function bindSignal(fetchImpl: FetchLike, signal: AbortSignal): FetchLike {
  return (input, init) => fetchImpl(input, { ...init, signal });
}

/** A function call, so the check is not narrowed away after an earlier test of the same property. */
function isAborted(signal: AbortSignal): boolean {
  return signal.aborted;
}

/**
 * Runs `run` with a signal that aborts when the deadline passes or `outer` aborts. A deadline
 * expiry becomes VoiceError("timeout"); an outer abort propagates as the fetch threw it.
 */
export async function withDeadline<T>(
  timeoutMs: number,
  run: (signal: AbortSignal) => Promise<T>,
  outer?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  const expiry = { fired: false };
  const timer = setTimeout(() => {
    expiry.fired = true;
    controller.abort();
  }, timeoutMs);
  const onOuterAbort = (): void => {
    controller.abort();
  };
  if (outer?.aborted === true) {
    controller.abort();
  } else {
    outer?.addEventListener("abort", onOuterAbort, { once: true });
  }
  try {
    return await run(controller.signal);
  } catch (error) {
    if (expiry.fired) {
      throw new VoiceError("timeout", "speech request timed out");
    }
    throw error;
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", onOuterAbort);
  }
}

/** Maps an HTTP failure from the speech routes to a voice reason (see http/routes/speech.ts). */
export function reasonFor(status: number, code: string | null): VoiceErrorReason {
  if (status === 429) {
    return "limited";
  }
  if (status === 504) {
    return "timeout";
  }
  switch (code) {
    case "speech-timeout":
      return "timeout";
    case "speech-rejected":
    case "payload-too-large":
    case "unsupported-media-type":
      return "rejected";
    default:
      return "unavailable";
  }
}

/** Normalises anything thrown by a speech request into a VoiceError. */
export function toVoiceError(error: unknown): VoiceError {
  if (error instanceof VoiceError) {
    return error;
  }
  if (error instanceof ApiError) {
    return new VoiceError(
      reasonFor(error.status, error.code),
      `speech request failed with status ${String(error.status)}`,
    );
  }
  return new VoiceError("unavailable", "speech request failed");
}

async function transcribeOnce(
  input: { readonly audio: AudioBytes; readonly lang: string },
  fetchImpl: FetchLike,
  signal: AbortSignal,
): Promise<{ readonly text: string; readonly language: string | null }> {
  // sendRequest only sends JSON, so the WAV goes out as a raw binary body here.
  const path = `/speech/transcriptions?lang=${encodeURIComponent(input.lang)}`;
  const response = await fetchImpl(API_BASE_PATH + path, {
    method: "POST",
    headers: { "content-type": "audio/wav", accept: "application/json" },
    credentials: "include",
    body: input.audio,
    signal,
  });
  if (!response.ok) {
    throw new ApiError(response.status, path, await readProblem(response));
  }
  const data: unknown = await response.json();
  return transcriptionSchema.parse(data);
}

/** Server STT: one WAV per utterance to POST /speech/transcriptions (ADR-022). */
export function createServerStt(options: ServerSpeechOptions = {}): SpeechToText {
  const fetchImpl = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? TRANSCRIBE_TIMEOUT_MS;
  return {
    async transcribe(input) {
      try {
        return await withDeadline(timeoutMs, (signal) => transcribeOnce(input, fetchImpl, signal));
      } catch (error) {
        throw toVoiceError(error);
      }
    },
  };
}

async function synthesizeOnce(
  input: { readonly text: string; readonly lang: string },
  fetchImpl: FetchLike,
  signal: AbortSignal,
): Promise<Blob> {
  const response = await sendRequest(
    {
      method: "POST",
      path: "/speech/synthesis",
      body: { text: input.text, lang: input.lang },
      okStatuses: [200],
    },
    bindSignal(fetchImpl, signal),
  );
  return response.blob();
}

/**
 * Server TTS: one sentence to POST /speech/synthesis, then played. Resolves without playing when
 * the signal aborts (barge-in), before or during the fetch.
 */
export function createServerTts(options: ServerTtsOptions): TextToSpeech {
  const fetchImpl = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? SYNTHESIS_TIMEOUT_MS;
  return {
    async speak(input, signal, onStart) {
      if (isAborted(signal)) {
        return;
      }
      let clip: Blob;
      try {
        clip = await withDeadline(
          timeoutMs,
          (deadline) => synthesizeOnce(input, fetchImpl, deadline),
          signal,
        );
      } catch (error) {
        if (isAborted(signal)) {
          return;
        }
        throw toVoiceError(error);
      }
      if (isAborted(signal)) {
        return;
      }
      await options.player.play(clip, signal, onStart);
    },
  };
}

function playFailure(error: unknown): VoiceError {
  const name =
    typeof error === "object" && error !== null && "name" in error ? error.name : undefined;
  return name === "NotAllowedError"
    ? new VoiceError("denied", "audio playback was blocked")
    : new VoiceError("unavailable", "audio playback failed");
}

export function browserAudioDeps(): AudioPlayerDeps {
  return {
    createElement: () => new Audio(),
    createObjectUrl: (clip) => URL.createObjectURL(clip),
    revokeObjectUrl: (url) => {
      URL.revokeObjectURL(url);
    },
  };
}

interface PlaybackCallbacks {
  readonly onStart: () => void;
  readonly finish: (error?: VoiceError) => void;
}

/** Connects the element and the caller's signal to the player's callbacks. All listeners share `scope`. */
function attachPlaybackListeners(
  audio: HTMLAudioElement,
  signal: AbortSignal,
  scope: AbortSignal,
  callbacks: PlaybackCallbacks,
): void {
  const { onStart, finish } = callbacks;
  audio.addEventListener(
    "playing",
    () => {
      onStart();
    },
    { signal: scope, once: true },
  );
  audio.addEventListener(
    "ended",
    () => {
      finish();
    },
    { signal: scope },
  );
  audio.addEventListener(
    "error",
    () => {
      finish(new VoiceError("unavailable", "audio playback failed"));
    },
    { signal: scope },
  );
  signal.addEventListener(
    "abort",
    () => {
      finish();
    },
    { signal: scope },
  );
}

/**
 * Plays a clip through an HTMLAudioElement. Listeners are scoped to one AbortController, so
 * finishing (ended, error, abort) removes them all. `onStart` fires on the first "playing" event.
 */
export function createAudioElementPlayer(deps: AudioPlayerDeps = browserAudioDeps()): AudioPlayer {
  return {
    play(clip, signal, onStart) {
      return new Promise<void>((resolve, reject) => {
        const audio = deps.createElement();
        const url = deps.createObjectUrl(clip);
        const scope = new AbortController();
        let settled = false;
        const finish = (error?: VoiceError): void => {
          if (settled) {
            return;
          }
          settled = true;
          scope.abort();
          audio.pause();
          deps.revokeObjectUrl(url);
          if (error === undefined) {
            resolve();
          } else {
            reject(error);
          }
        };
        attachPlaybackListeners(audio, signal, scope.signal, { onStart, finish });
        audio.src = url;
        if (isAborted(signal)) {
          finish();
          return;
        }
        audio.play().catch((error: unknown) => {
          finish(playFailure(error));
        });
      });
    },
  };
}

/** Clamps a duration to the integer range POST /speech/latency accepts (0..600000 ms). */
export function clampMs(ms: number): number {
  if (!Number.isFinite(ms)) {
    return 0;
  }
  return Math.min(LATENCY_MAX_MS, Math.max(0, Math.round(ms)));
}

/** Fire-and-forget latency samples (SPEC-16). Failures are dropped: metrics never block a turn. */
export function createLatencyReporter(
  options: { readonly fetch?: FetchLike } = {},
): LatencyReporter {
  const fetchImpl = options.fetch ?? fetch;
  return {
    report(sample) {
      const entry = {
        stage: sample.stage,
        ms: clampMs(sample.ms),
        ...(sample.turnId === undefined ? {} : { turnId: sample.turnId }),
      };
      sendRequest(
        { method: "POST", path: "/speech/latency", body: { samples: [entry] }, okStatuses: [204] },
        fetchImpl,
      ).catch(() => undefined);
    },
  };
}
