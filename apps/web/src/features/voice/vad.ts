// Energy-based voice activity detection and utterance segmentation (SPEC-16).
// Pure: frames go in with their capture-clock time, segment events come out.

export interface VadOptions {
  /** RMS floor for a voiced frame while the tutor is silent. */
  readonly threshold: number;
  /** Higher floor while the tutor speaks, so the tutor's own echo does not count as barge-in. */
  readonly playbackThreshold: number;
  /** Voiced audio must last this long before an utterance starts; rejects clicks. */
  readonly minSpeechMs: number;
  /** Silence after the last voiced frame that ends the learner's turn (700 ms, SPEC-16). */
  readonly hangoverMs: number;
  /** Audio kept from before the onset so the first syllable is not cut. */
  readonly prerollMs: number;
}

export const VAD_DEFAULTS: VadOptions = {
  threshold: 0.015,
  playbackThreshold: 0.05,
  minSpeechMs: 150,
  hangoverMs: 700,
  prerollMs: 300,
};

export interface AudioFrame {
  /** Milliseconds on the capture clock at the first sample. */
  readonly at: number;
  readonly sampleRate: number;
  readonly samples: Float32Array;
  /** Whether the tutor's audio was playing while this frame was captured. */
  readonly playing: boolean;
}

export type SegmentEvent =
  | { readonly type: "speechStart"; readonly at: number; readonly bargeIn: boolean }
  | {
      readonly type: "speechEnd";
      readonly startedAt: number;
      readonly endedAt: number;
      readonly sampleRate: number;
      readonly samples: Float32Array;
    };

export interface Segmenter {
  push(frame: AudioFrame): SegmentEvent[];
}

interface Chunk {
  readonly samples: Float32Array;
  readonly ms: number;
}

type Phase = "silent" | "onset" | "speaking";

interface SegmenterState {
  phase: Phase;
  onsetAt: number;
  onsetPlaying: boolean;
  lastVoicedAt: number;
  preroll: Chunk[];
  prerollMs: number;
  captured: Float32Array[];
}

export function rms(samples: Float32Array): number {
  if (samples.length === 0) {
    return 0;
  }
  let sum = 0;
  for (const sample of samples) {
    sum += sample * sample;
  }
  return Math.sqrt(sum / samples.length);
}

export function concatSamples(chunks: readonly Float32Array[]): Float32Array {
  const total = chunks.reduce((length, chunk) => length + chunk.length, 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function durationMs(samples: Float32Array, sampleRate: number): number {
  return (samples.length * 1000) / sampleRate;
}

function freshState(): SegmenterState {
  return {
    phase: "silent",
    onsetAt: 0,
    onsetPlaying: false,
    lastVoicedAt: 0,
    preroll: [],
    prerollMs: 0,
    captured: [],
  };
}

function keepPreroll(state: SegmenterState, frame: AudioFrame, limitMs: number): void {
  const ms = durationMs(frame.samples, frame.sampleRate);
  state.preroll.push({ samples: frame.samples, ms });
  state.prerollMs += ms;
  while (state.prerollMs > limitMs && state.preroll.length > 0) {
    const head = state.preroll.shift();
    if (head !== undefined) {
      state.prerollMs -= head.ms;
    }
  }
}

/** Drops the utterance in progress and keeps this frame as the next preroll. */
function endWithFrame(state: SegmenterState, frame: AudioFrame, options: VadOptions): void {
  state.phase = "silent";
  state.captured = [];
  keepPreroll(state, frame, options.prerollMs);
}

function startIfLongEnough(
  state: SegmenterState,
  frame: AudioFrame,
  options: VadOptions,
): SegmentEvent[] {
  if (frame.at - state.onsetAt < options.minSpeechMs) {
    return [];
  }
  state.phase = "speaking";
  return [{ type: "speechStart", at: state.onsetAt, bargeIn: state.onsetPlaying }];
}

function fromSilence(
  state: SegmenterState,
  frame: AudioFrame,
  voiced: boolean,
  options: VadOptions,
): SegmentEvent[] {
  if (!voiced) {
    keepPreroll(state, frame, options.prerollMs);
    return [];
  }
  state.phase = "onset";
  state.onsetAt = frame.at;
  state.onsetPlaying = frame.playing;
  state.lastVoicedAt = frame.at;
  state.captured = [...state.preroll.map((chunk) => chunk.samples), frame.samples];
  state.preroll = [];
  state.prerollMs = 0;
  return startIfLongEnough(state, frame, options);
}

function fromOnset(
  state: SegmenterState,
  frame: AudioFrame,
  voiced: boolean,
  options: VadOptions,
): SegmentEvent[] {
  if (!voiced) {
    endWithFrame(state, frame, options);
    return [];
  }
  state.lastVoicedAt = frame.at;
  return startIfLongEnough(state, frame, options);
}

function fromSpeech(
  state: SegmenterState,
  frame: AudioFrame,
  voiced: boolean,
  options: VadOptions,
): SegmentEvent[] {
  if (voiced) {
    state.lastVoicedAt = frame.at;
    return [];
  }
  if (frame.at - state.lastVoicedAt < options.hangoverMs) {
    return [];
  }
  const end: SegmentEvent = {
    type: "speechEnd",
    startedAt: state.onsetAt,
    endedAt: state.lastVoicedAt,
    sampleRate: frame.sampleRate,
    samples: concatSamples(state.captured),
  };
  endWithFrame(state, frame, options);
  return [end];
}

/**
 * Turns frames into speech segments. Speech starts once voiced audio has lasted minSpeechMs
 * and ends after hangoverMs of silence since the last voiced frame. The segment audio runs
 * from the preroll before the onset to the end of the hangover.
 */
export function createSegmenter(options: VadOptions = VAD_DEFAULTS): Segmenter {
  const state = freshState();
  return {
    push(frame: AudioFrame): SegmentEvent[] {
      const floor = frame.playing ? options.playbackThreshold : options.threshold;
      const voiced = rms(frame.samples) >= floor;
      if (state.phase === "silent") {
        return fromSilence(state, frame, voiced, options);
      }
      state.captured.push(frame.samples);
      return state.phase === "onset"
        ? fromOnset(state, frame, voiced, options)
        : fromSpeech(state, frame, voiced, options);
    },
  };
}
