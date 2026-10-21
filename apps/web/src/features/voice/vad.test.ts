import { describe, expect, it } from "vitest";
import {
  type AudioFrame,
  concatSamples,
  createSegmenter,
  rms,
  type Segmenter,
  type SegmentEvent,
  VAD_DEFAULTS,
} from "./vad";

const SAMPLE_RATE = 16_000;
const FRAME_MS = 20;
const FRAME_SAMPLES = (SAMPLE_RATE * FRAME_MS) / 1000;
const LOUD = 0.1;
const SILENT = 0;
/** Tutor audio leaking into the microphone: above the silent-time floor, below the playback floor. */
const BLEED = 0.03;

function frame(at: number, amplitude: number, playing = false): AudioFrame {
  return {
    at,
    sampleRate: SAMPLE_RATE,
    samples: new Float32Array(FRAME_SAMPLES).fill(amplitude),
    playing,
  };
}

/** One frame every FRAME_MS, from `from` to `to` inclusive. */
function span(from: number, to: number, amplitude: number, playing = false): AudioFrame[] {
  const frames: AudioFrame[] = [];
  for (let at = from; at <= to; at += FRAME_MS) {
    frames.push(frame(at, amplitude, playing));
  }
  return frames;
}

function drive(segmenter: Segmenter, frames: readonly AudioFrame[]): SegmentEvent[] {
  return frames.flatMap((next) => segmenter.push(next));
}

type SpeechEnd = Extract<SegmentEvent, { type: "speechEnd" }>;

function speechEndOf(events: readonly SegmentEvent[]): SpeechEnd | undefined {
  return events.find((event): event is SpeechEnd => event.type === "speechEnd");
}

describe("voice activity defaults", () => {
  it("uses the 700 ms end-of-turn hangover from SPEC-16", () => {
    expect(VAD_DEFAULTS.hangoverMs).toBe(700);
  });
});

describe("voice activity segmentation", () => {
  it("ignores a click shorter than minSpeechMs", () => {
    const events = drive(createSegmenter(), [...span(0, 0, LOUD), ...span(20, 1_200, SILENT)]);
    expect(events).toEqual([]);
  });

  it("starts speech once voiced audio has lasted minSpeechMs", () => {
    const segmenter = createSegmenter();
    expect(drive(segmenter, span(0, 140, LOUD))).toEqual([]);
    expect(drive(segmenter, span(160, 160, LOUD))).toEqual([
      { type: "speechStart", at: 0, bargeIn: false },
    ]);
  });

  it("ends the utterance only after the hangover of silence", () => {
    const segmenter = createSegmenter();
    drive(segmenter, span(0, 200, LOUD));
    expect(drive(segmenter, span(220, 880, SILENT))).toEqual([]);

    const events = drive(segmenter, span(900, 900, SILENT));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: "speechEnd",
      startedAt: 0,
      endedAt: 200,
      sampleRate: SAMPLE_RATE,
    });
    expect(speechEndOf(events)?.samples).toHaveLength(46 * FRAME_SAMPLES);
  });

  it("keeps a pause shorter than the hangover inside the utterance", () => {
    const segmenter = createSegmenter();
    drive(segmenter, span(0, 200, LOUD));
    expect(drive(segmenter, span(220, 800, SILENT))).toEqual([]);
    expect(drive(segmenter, span(820, 820, LOUD))).toEqual([]);

    const events = drive(segmenter, span(840, 1_520, SILENT));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: "speechEnd", startedAt: 0, endedAt: 820 });
  });

  it("starts a new utterance after the previous one ends", () => {
    const segmenter = createSegmenter();
    drive(segmenter, span(0, 200, LOUD));
    const ended = drive(segmenter, span(220, 900, SILENT));
    expect(ended).toHaveLength(1);
    expect(ended[0]).toMatchObject({ type: "speechEnd" });
    expect(drive(segmenter, span(1_000, 1_200, LOUD))).toEqual([
      { type: "speechStart", at: 1_000, bargeIn: false },
    ]);
  });
});

describe("voice activity onset", () => {
  it("uses the playback threshold while the tutor is speaking, and marks the onset as barge-in", () => {
    const segmenter = createSegmenter();
    expect(drive(segmenter, span(0, 400, BLEED, true))).toEqual([]);
    expect(drive(segmenter, span(420, 600, LOUD, true))).toEqual([
      { type: "speechStart", at: 420, bargeIn: true },
    ]);
  });

  it("counts the tutor's bleed as speech when nothing is playing", () => {
    expect(drive(createSegmenter(), span(0, 200, BLEED))).toEqual([
      { type: "speechStart", at: 0, bargeIn: false },
    ]);
  });

  it("includes the preroll before the onset so the first syllable is kept", () => {
    const quiet = 0.002;
    const segmenter = createSegmenter();
    drive(segmenter, span(0, 380, quiet));
    const events = [
      ...drive(segmenter, span(400, 600, LOUD)),
      ...drive(segmenter, span(620, 1_300, SILENT)),
    ];

    const end = speechEndOf(events);
    expect(end).toMatchObject({ startedAt: 400, endedAt: 600 });
    // 15 preroll frames (300 ms) plus the 46 frames from the onset to the end of the hangover.
    expect(end?.samples).toHaveLength((15 + 46) * FRAME_SAMPLES);
    expect(end?.samples[14 * FRAME_SAMPLES]).toBeCloseTo(quiet);
    expect(end?.samples[15 * FRAME_SAMPLES]).toBeCloseTo(LOUD);
  });
});

describe("rms and concatSamples", () => {
  it("measures the root mean square of a frame", () => {
    expect(rms(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5);
    expect(rms(new Float32Array(0))).toBe(0);
  });

  it("joins chunks in order", () => {
    expect(Array.from(concatSamples([new Float32Array([1, 2]), new Float32Array([3])]))).toEqual([
      1, 2, 3,
    ]);
  });
});
