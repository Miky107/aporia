import { describe, expect, it } from "vitest";
import {
  type CaptureBlock,
  type CaptureHandlers,
  type OpenCapture,
  createChunker,
  createMicListener,
} from "./micCapture";
import { type AudioBytes, type ListenerEvent, type ListenerSession, VoiceError } from "./ports";
import { VAD_DEFAULTS } from "./vad";

const SAMPLE_RATE = 16_000;
const FRAME_MS = 20;
const FRAME_SAMPLES = (SAMPLE_RATE * FRAME_MS) / 1000;
const LOUD = 0.1;
const SILENT = 0;
/** Tutor audio leaking into the microphone: above the silent-time floor, below the playback floor. */
const BLEED = 0.03;

function block(
  at: number,
  amplitude: number,
  length = FRAME_SAMPLES,
  sampleRate = SAMPLE_RATE,
): CaptureBlock {
  return { at, sampleRate, samples: new Float32Array(length).fill(amplitude) };
}

function flush(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function wavInfo(audio: AudioBytes): {
  riff: string;
  channels: number;
  sampleRate: number;
  bits: number;
  dataBytes: number;
} {
  const view = new DataView(audio.buffer, audio.byteOffset, audio.byteLength);
  return {
    riff: new TextDecoder().decode(audio.subarray(0, 4)),
    channels: view.getUint16(22, true),
    sampleRate: view.getUint32(24, true),
    bits: view.getUint16(34, true),
    dataBytes: view.getUint32(40, true),
  };
}

interface Control {
  handlers: CaptureHandlers | null;
  stops: number;
}

interface Rig {
  readonly events: ListenerEvent[];
  readonly control: Control;
  readonly session: ListenerSession;
}

/** Starts the listener with a fake capture. `open` is the outcome of opening the microphone. */
function listen(open: Error | "open" = "open"): Rig {
  const events: ListenerEvent[] = [];
  const control: Control = { handlers: null, stops: 0 };
  const openCapture: OpenCapture = (handlers) => {
    control.handlers = handlers;
    if (open !== "open") {
      return Promise.reject(open);
    }
    return Promise.resolve({
      stop: () => {
        control.stops += 1;
      },
    });
  };
  const session = createMicListener({ openCapture, vad: VAD_DEFAULTS }).start("es", (event) => {
    events.push(event);
  });
  return { events, control, session };
}

/** Delivers one 20 ms block per step from `from` to `to` inclusive. The capture must be open. */
function feed(rig: Rig, from: number, to: number, amplitude: number): void {
  const handlers = rig.control.handlers;
  if (handlers === null) {
    throw new Error("capture was never opened");
  }
  for (let at = from; at <= to; at += FRAME_MS) {
    handlers.onFrame(block(at, amplitude));
  }
}

describe("createChunker", () => {
  it("cuts blocks into 20 ms frames, carries the remainder, and stamps each frame with its first sample", () => {
    const chunker = createChunker();
    const first = chunker.push({ at: 0, sampleRate: SAMPLE_RATE, samples: new Float32Array(1000) });
    expect(first.map((frame) => [frame.at, frame.samples.length, frame.playing])).toStrictEqual([
      [0, 320, false],
      [20, 320, false],
      [40, 320, false],
    ]);
    // The 40 leftover samples started at 60 ms, whatever the next block's own timestamp says.
    const second = chunker.push({
      at: 50,
      sampleRate: SAMPLE_RATE,
      samples: new Float32Array(280),
    });
    expect(second.map((frame) => [frame.at, frame.samples.length])).toStrictEqual([[60, 320]]);
  });

  it("sizes frames from the capture rate", () => {
    const frames = createChunker().push({
      at: 0,
      sampleRate: 48_000,
      samples: new Float32Array(1920),
    });
    expect(frames.map((frame) => frame.samples.length)).toStrictEqual([960, 960]);
  });
});

describe("createMicListener speech segments", () => {
  it("emits SPEECH_START, then one 16 kHz WAV when the turn ends after the hangover", () => {
    const rig = listen();
    feed(rig, 0, 400, LOUD);
    feed(rig, 420, 1100, SILENT);
    expect(rig.events.map((event) => event.type)).toStrictEqual(["SPEECH_START", "AUDIO"]);
    const utterance = rig.events[1];
    if (utterance?.type !== "AUDIO") {
      throw new Error("no utterance emitted");
    }
    // The turn ends 700 ms after the last voiced frame, so captureMs is the hangover itself.
    expect(utterance.captureMs).toBe(700);
    // 0 to 1120 ms: 420 ms of speech plus the 700 ms hangover, PCM16 at 16 kHz mono.
    expect(wavInfo(utterance.audio)).toStrictEqual({
      riff: "RIFF",
      channels: 1,
      sampleRate: 16_000,
      bits: 16,
      dataBytes: 1120 * 16 * 2,
    });
  });

  it("drops a click shorter than minSpeechMs without emitting anything", () => {
    const rig = listen();
    feed(rig, 0, 60, LOUD);
    feed(rig, 80, 900, SILENT);
    expect(rig.events).toStrictEqual([]);
  });

  it("reads tutor bleed as silence while the tutor plays, then as speech once it stops", () => {
    const rig = listen();
    rig.session.setPlaying(true);
    feed(rig, 0, 600, BLEED);
    expect(rig.events).toStrictEqual([]);
    rig.session.setPlaying(false);
    feed(rig, 620, 800, BLEED);
    expect(rig.events).toStrictEqual([{ type: "SPEECH_START" }]);
  });

  it("lets a loud interruption over the tutor's audio start speech while the tutor plays (barge-in)", () => {
    const rig = listen();
    rig.session.setPlaying(true);
    feed(rig, 0, 200, LOUD);
    expect(rig.events).toStrictEqual([{ type: "SPEECH_START" }]);
  });
});

describe("createMicListener capture lifecycle", () => {
  it("reports a denied microphone as LISTENER_FAILED with the VoiceError reason", async () => {
    const rig = listen(new VoiceError("denied", "microphone blocked"));
    await flush();
    expect(rig.events).toStrictEqual([{ type: "LISTENER_FAILED", reason: "denied" }]);
  });

  it("reports other open failures as unavailable", async () => {
    const rig = listen(new Error("no input device"));
    await flush();
    expect(rig.events).toStrictEqual([{ type: "LISTENER_FAILED", reason: "unavailable" }]);
  });

  it("reports a capture that dies after it opened, releases it, and ignores later frames", async () => {
    const rig = listen();
    await flush();
    rig.control.handlers?.onFail("unavailable");
    feed(rig, 0, 400, LOUD);
    expect(rig.events).toStrictEqual([{ type: "LISTENER_FAILED", reason: "unavailable" }]);
    expect(rig.control.stops).toBe(1);
  });

  it("releases the capture on stop and emits nothing after it", async () => {
    const rig = listen();
    await flush();
    feed(rig, 0, 200, LOUD);
    rig.session.stop();
    feed(rig, 220, 1000, SILENT);
    expect(rig.events).toStrictEqual([{ type: "SPEECH_START" }]);
    expect(rig.control.stops).toBe(1);
  });

  it("releases a capture that opens after the listener was stopped", async () => {
    const rig = listen();
    rig.session.stop();
    await flush();
    expect(rig.control.stops).toBe(1);
  });

  it("does not report a failure that arrives after stop", async () => {
    const rig = listen();
    await flush();
    rig.session.stop();
    rig.control.handlers?.onFail("unavailable");
    expect(rig.events).toStrictEqual([]);
  });
});
