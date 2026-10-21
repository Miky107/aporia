// Microphone listener (SPEC-16, ADR-022). Capture blocks from the browser are re-chunked to about
// 20 ms, run through the energy VAD, and each finished utterance leaves as one 16 kHz WAV.
// The capture port is injected, so the logic is tested without a microphone; the browser glue
// is in captureWorklet.ts.
import {
  createSegmenter,
  concatSamples,
  VAD_DEFAULTS,
  type AudioFrame,
  type SegmentEvent,
  type VadOptions,
} from "./vad";
import { toWav16k } from "./wav";
import {
  VoiceError,
  type ListenerEvent,
  type ListenerSession,
  type VoiceErrorReason,
  type VoiceListener,
} from "./ports";

/** A raw block as the capture backend delivers it; its length depends on the backend, not on 20 ms. */
export interface CaptureBlock {
  /** Milliseconds on the capture clock at the first sample. */
  readonly at: number;
  readonly sampleRate: number;
  readonly samples: Float32Array;
}

export interface CaptureHandlers {
  readonly onFrame: (block: CaptureBlock) => void;
  /** The capture died after it opened (device removed, permission revoked). */
  readonly onFail: (reason: VoiceErrorReason) => void;
}

export interface CaptureSession {
  stop(): void;
}

/** Opens the microphone. Rejects with a VoiceError when it cannot. */
export type OpenCapture = (handlers: CaptureHandlers) => Promise<CaptureSession>;

const CHUNK_MS = 20;

export interface Chunker {
  push(block: CaptureBlock): AudioFrame[];
}

/**
 * Cuts blocks into CHUNK_MS frames. A frame's `at` is the capture time of its first sample.
 * The `playing` flag is left false here and set by the listener, which knows the tutor state.
 */
export function createChunker(): Chunker {
  let pending: Float32Array[] = [];
  let pendingLength = 0;
  let pendingAt = 0;
  return {
    push(block) {
      if (pendingLength === 0) {
        pendingAt = block.at;
      }
      pending.push(block.samples);
      pendingLength += block.samples.length;
      const size = Math.round((block.sampleRate * CHUNK_MS) / 1000);
      const frames: AudioFrame[] = [];
      while (size > 0 && pendingLength >= size) {
        const joined = concatSamples(pending);
        frames.push({
          at: pendingAt,
          sampleRate: block.sampleRate,
          samples: joined.slice(0, size),
          playing: false,
        });
        const rest = joined.slice(size);
        pending = rest.length > 0 ? [rest] : [];
        pendingLength = rest.length;
        pendingAt += (size * 1000) / block.sampleRate;
      }
      return frames;
    },
  };
}

function toSegmentEvents(event: SegmentEvent, closedAt: number): ListenerEvent[] {
  if (event.type === "speechStart") {
    return [{ type: "SPEECH_START" }];
  }
  // captureMs: from the last voiced frame to the frame that closed the utterance (the hangover,
  // plus up to one chunk). Encoding time is not included.
  return [
    {
      type: "AUDIO",
      audio: toWav16k(event.samples, event.sampleRate),
      captureMs: Math.max(0, Math.round(closedAt - event.endedAt)),
    },
  ];
}

interface ListenState {
  playing: boolean;
  stopped: boolean;
  session: CaptureSession | null;
}

/** Listener that opens the microphone with the injected port and segments it into utterances. */
export function createMicListener(options: {
  readonly openCapture: OpenCapture;
  readonly vad?: VadOptions;
}): VoiceListener {
  return {
    start(_lang: string, emit: (event: ListenerEvent) => void): ListenerSession {
      const state: ListenState = { playing: false, stopped: false, session: null };
      const segmenter = createSegmenter(options.vad ?? VAD_DEFAULTS);
      const chunker = createChunker();

      const stop = (): void => {
        state.stopped = true;
        state.session?.stop();
        state.session = null;
      };
      const fail = (reason: VoiceErrorReason): void => {
        if (state.stopped) {
          return;
        }
        stop();
        emit({ type: "LISTENER_FAILED", reason });
      };
      const onFrame = (block: CaptureBlock): void => {
        if (state.stopped) {
          return;
        }
        for (const chunk of chunker.push(block)) {
          const frame: AudioFrame = { ...chunk, playing: state.playing };
          for (const event of segmenter.push(frame)) {
            for (const out of toSegmentEvents(event, frame.at)) {
              emit(out);
            }
          }
        }
      };

      options.openCapture({ onFrame, onFail: fail }).then(
        (session) => {
          if (state.stopped) {
            session.stop();
          } else {
            state.session = session;
          }
        },
        (error: unknown) => {
          fail(error instanceof VoiceError ? error.reason : "unavailable");
        },
      );

      return {
        stop,
        setPlaying(playing) {
          state.playing = playing;
        },
      };
    },
  };
}
