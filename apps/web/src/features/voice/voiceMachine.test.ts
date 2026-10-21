import { describe, expect, it } from "vitest";
import { createActor } from "xstate";
import {
  VoiceError,
  type AudioBytes,
  type LatencyStage,
  type ListenerEvent,
  type SpeechToText,
  type TextToSpeech,
  type Transcript,
  type VoiceListener,
} from "./ports";
import { voiceMachine, voicePhase, type VoiceEmitted } from "./voiceMachine";

interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
  readonly reject: (reason: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  let reject: (reason: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function flush(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

const AUDIO: AudioBytes = new Uint8Array(new ArrayBuffer(4));

interface ListenerRig {
  readonly listener: VoiceListener;
  readonly starts: string[];
  readonly playing: boolean[];
  stops: number;
  send(event: ListenerEvent): void;
}

function fakeListener(): ListenerRig {
  let emit: (event: ListenerEvent) => void = () => undefined;
  const rig: ListenerRig = {
    starts: [],
    playing: [],
    stops: 0,
    listener: {
      start: (lang, sink) => {
        rig.starts.push(lang);
        emit = sink;
        return {
          stop: () => {
            rig.stops += 1;
          },
          setPlaying: (value) => {
            rig.playing.push(value);
          },
        };
      },
    },
    send: (event) => {
      emit(event);
    },
  };
  return rig;
}

function fakeStt(): { stt: SpeechToText; pending: Deferred<Transcript>[] } {
  const pending: Deferred<Transcript>[] = [];
  return {
    pending,
    stt: {
      transcribe: () => {
        const next = deferred<Transcript>();
        pending.push(next);
        return next.promise;
      },
    },
  };
}

interface Sentence {
  readonly text: string;
  readonly signal: AbortSignal;
  readonly onStart: () => void;
  readonly done: Deferred<undefined>;
}

function fakeTts(): { tts: TextToSpeech; sentences: Sentence[] } {
  const sentences: Sentence[] = [];
  return {
    sentences,
    tts: {
      speak: ({ text }, signal, onStart) => {
        const done = deferred<undefined>();
        sentences.push({ text, signal, onStart, done });
        return done.promise;
      },
    },
  };
}

interface LatencyRow {
  readonly stage: LatencyStage;
  readonly ms: number;
  readonly turnId: string;
}

function harness() {
  const listener = fakeListener();
  const stt = fakeStt();
  const tts = fakeTts();
  const latency: LatencyRow[] = [];
  const clock = { now: 0 };
  const turns: VoiceEmitted[] = [];
  const actor = createActor(voiceMachine, {
    input: {
      lang: "es",
      ports: {
        listener: listener.listener,
        stt: stt.stt,
        tts: tts.tts,
        latency: {
          report: (row) => {
            latency.push(row);
          },
        },
      },
      clock: () => clock.now,
    },
  });
  actor.on("turn", (event) => {
    turns.push(event);
  });
  actor.start();
  actor.send({ type: "START" });
  return { actor, listener, stt: stt.pending, sentences: tts.sentences, latency, clock, turns };
}

type Harness = ReturnType<typeof harness>;

/** One learner utterance: the listener hands over audio, then STT answers with the text. */
async function learnerSays(h: Harness, text: string): Promise<void> {
  h.actor.send({ type: "AUDIO", audio: AUDIO, captureMs: 700 });
  h.stt.at(-1)?.resolve({ text, language: "es" });
  await flush();
}

describe("voiceMachine session lifecycle", () => {
  it("listens once started, with the speech region quiet", () => {
    const h = harness();
    expect(h.actor.getSnapshot().value).toStrictEqual({
      active: { turn: "listening", speech: "quiet" },
    });
    expect(voicePhase(h.actor.getSnapshot())).toBe("listening");
    expect(h.listener.starts).toStrictEqual(["es"]);
  });

  it("stop returns to idle and releases the listener", () => {
    const h = harness();
    h.actor.send({ type: "STOP" });
    expect(h.actor.getSnapshot().value).toBe("idle");
    expect(h.listener.stops).toBe(1);
    expect(voicePhase(h.actor.getSnapshot())).toBe("idle");
  });

  it("moves to failed on a listener failure and restarts on START", () => {
    const h = harness();
    h.listener.send({ type: "LISTENER_FAILED", reason: "denied" });
    expect(h.actor.getSnapshot().value).toBe("failed");
    expect(h.actor.getSnapshot().context.error).toBe("denied");
    expect(h.listener.stops).toBe(1);
    expect(voicePhase(h.actor.getSnapshot())).toBe("failed");
    h.actor.send({ type: "START" });
    expect(h.listener.starts).toHaveLength(2);
    expect(h.actor.getSnapshot().context.error).toBeNull();
  });
});

describe("voiceMachine learner turns", () => {
  it("transcribes a finished utterance and emits it as a turn for the tutor", async () => {
    const h = harness();
    h.actor.send({ type: "AUDIO", audio: AUDIO, captureMs: 700 });
    expect(voicePhase(h.actor.getSnapshot())).toBe("transcribing");
    h.stt.at(-1)?.resolve({ text: " hola ", language: "es" });
    await flush();
    expect(h.turns).toStrictEqual([{ type: "turn", text: "hola", lang: "es", interrupted: false }]);
    expect(voicePhase(h.actor.getSnapshot())).toBe("awaitingTutor");
  });

  it("ignores an empty transcript and keeps listening", async () => {
    const h = harness();
    await learnerSays(h, "   ");
    expect(h.turns).toStrictEqual([]);
    expect(voicePhase(h.actor.getSnapshot())).toBe("listening");
  });

  it("returns to listening with the reason when transcription fails", async () => {
    const h = harness();
    h.actor.send({ type: "AUDIO", audio: AUDIO, captureMs: 700 });
    h.stt.at(-1)?.reject(new VoiceError("timeout", "slow engine"));
    await flush();
    expect(voicePhase(h.actor.getSnapshot())).toBe("listening");
    expect(h.actor.getSnapshot().context.error).toBe("timeout");
    expect(h.turns).toStrictEqual([]);
  });

  it("starts a new turn when the learner speaks again before the tutor is done", async () => {
    const h = harness();
    await learnerSays(h, "hola");
    await learnerSays(h, "otra vez");
    expect(h.turns.map((turn) => turn.text)).toStrictEqual(["hola", "otra vez"]);
  });

  it("accepts a browser recognizer transcript without an audio round trip", () => {
    const h = harness();
    h.listener.send({ type: "TRANSCRIPT", text: "hola", confidence: 0.9 });
    expect(h.turns).toStrictEqual([
      { type: "turn", text: "hola", lang: "es", interrupted: false, sttConfidence: 0.9 },
    ]);
    expect(voicePhase(h.actor.getSnapshot())).toBe("awaitingTutor");
  });
});

describe("voiceMachine tutor speech", () => {
  it("plays queued sentences in order and returns to listening once the tutor is done", async () => {
    const h = harness();
    await learnerSays(h, "hola");
    h.actor.send({ type: "SPEAK", text: "uno" });
    h.actor.send({ type: "SPEAK", text: "dos" });
    expect(h.sentences.map((s) => s.text)).toStrictEqual(["uno"]);
    expect(voicePhase(h.actor.getSnapshot())).toBe("speaking");
    h.sentences[0]?.done.resolve(undefined);
    await flush();
    // The reentered playing state starts the speaker on the new queue head.
    expect(h.sentences.map((s) => s.text)).toStrictEqual(["uno", "dos"]);
    h.sentences[1]?.done.resolve(undefined);
    await flush();
    expect(voicePhase(h.actor.getSnapshot())).toBe("awaitingTutor");
    h.actor.send({ type: "TUTOR_DONE" });
    expect(voicePhase(h.actor.getSnapshot())).toBe("listening");
  });

  it("returns to listening when the last sentence ends after the tutor is already done", async () => {
    const h = harness();
    await learnerSays(h, "hola");
    h.actor.send({ type: "SPEAK", text: "uno" });
    h.actor.send({ type: "TUTOR_DONE" });
    expect(voicePhase(h.actor.getSnapshot())).toBe("speaking");
    h.sentences[0]?.done.resolve(undefined);
    await flush();
    expect(voicePhase(h.actor.getSnapshot())).toBe("listening");
  });

  it("tells the listener when tutor audio starts and stops", async () => {
    const h = harness();
    await learnerSays(h, "hola");
    h.actor.send({ type: "SPEAK", text: "uno" });
    h.sentences[0]?.done.resolve(undefined);
    await flush();
    expect(h.listener.playing).toStrictEqual([true, false]);
  });

  it("drops a failed sentence and still plays the next one", async () => {
    const h = harness();
    await learnerSays(h, "hola");
    h.actor.send({ type: "SPEAK", text: "uno" });
    h.actor.send({ type: "SPEAK", text: "dos" });
    h.sentences[0]?.done.reject(new VoiceError("unavailable", "tts down"));
    await flush();
    expect(h.sentences.map((s) => s.text)).toStrictEqual(["uno", "dos"]);
    expect(h.actor.getSnapshot().context.error).toBe("unavailable");
  });
});

describe("voiceMachine barge-in", () => {
  it("cuts the tutor, drops the rest of its reply, and marks the next turn interrupted", async () => {
    const h = harness();
    await learnerSays(h, "hola");
    h.actor.send({ type: "SPEAK", text: "uno" });
    h.actor.send({ type: "SPEAK", text: "dos" });
    h.listener.send({ type: "SPEECH_START" });
    expect(h.sentences[0]?.signal.aborted).toBe(true);
    expect(h.actor.getSnapshot().context.queue).toStrictEqual([]);
    expect(h.actor.getSnapshot().context.hearing).toBe(true);
    h.actor.send({ type: "SPEAK", text: "tres" });
    expect(h.sentences).toHaveLength(1);
    await learnerSays(h, "no");
    expect(h.turns.at(-1)).toStrictEqual({
      type: "turn",
      text: "no",
      lang: "es",
      interrupted: true,
    });
  });

  it("ignores the end of a cut sentence once the next reply has started", async () => {
    const h = harness();
    await learnerSays(h, "hola");
    h.actor.send({ type: "SPEAK", text: "uno" });
    h.listener.send({ type: "SPEECH_START" });
    await learnerSays(h, "no");
    h.actor.send({ type: "SPEAK", text: "nuevo" });
    h.sentences[0]?.done.resolve(undefined);
    await flush();
    expect(h.sentences.map((s) => s.text)).toStrictEqual(["uno", "nuevo"]);
    expect(h.actor.getSnapshot().context.queue).toStrictEqual(["nuevo"]);
    expect(voicePhase(h.actor.getSnapshot())).toBe("speaking");
  });

  it("consumes the interruption on the turn it marks", async () => {
    const h = harness();
    await learnerSays(h, "hola");
    h.actor.send({ type: "SPEAK", text: "uno" });
    h.listener.send({ type: "SPEECH_START" });
    await learnerSays(h, "no");
    await learnerSays(h, "entonces");
    expect(h.turns.map((turn) => turn.interrupted)).toStrictEqual([false, true, false]);
  });

  it("a learner speaking while no tutor audio plays only sets hearing", async () => {
    const h = harness();
    await learnerSays(h, "hola");
    h.listener.send({ type: "SPEECH_START" });
    expect(h.actor.getSnapshot().context.hearing).toBe(true);
    expect(h.actor.getSnapshot().context.interrupted).toBe(false);
  });
});

describe("voiceMachine latency", () => {
  it("reports capture, stt, first token and first audio for one turn", async () => {
    const h = harness();
    h.clock.now = 1000;
    h.actor.send({ type: "AUDIO", audio: AUDIO, captureMs: 700 });
    h.clock.now = 1500;
    h.stt.at(-1)?.resolve({ text: "hola", language: "es" });
    await flush();
    h.clock.now = 1700;
    h.actor.send({ type: "SPEAK", text: "uno" });
    h.clock.now = 1900;
    h.sentences[0]?.onStart();
    expect(h.latency).toStrictEqual([
      { stage: "capture", ms: 700, turnId: "t1" },
      { stage: "stt", ms: 500, turnId: "t1" },
      { stage: "first_token", ms: 200, turnId: "t1" },
      { stage: "first_audio", ms: 400, turnId: "t1" },
    ]);
  });

  it("reports no latency for a sentence spoken before any turn", () => {
    const h = harness();
    h.clock.now = 1700;
    h.actor.send({ type: "SPEAK", text: "uno" });
    h.sentences[0]?.onStart();
    expect(h.latency).toStrictEqual([]);
  });
});

describe("voicePhase", () => {
  it("maps the machine states to the phase the UI shows", () => {
    expect(voicePhase({ value: "idle" })).toBe("idle");
    expect(voicePhase({ value: "failed" })).toBe("failed");
    expect(voicePhase({ value: { active: { turn: "listening", speech: "quiet" } } })).toBe(
      "listening",
    );
    expect(voicePhase({ value: { active: { turn: "transcribing", speech: "quiet" } } })).toBe(
      "transcribing",
    );
    expect(voicePhase({ value: { active: { turn: "awaitingTutor", speech: "quiet" } } })).toBe(
      "awaitingTutor",
    );
    expect(voicePhase({ value: { active: { turn: "listening", speech: "playing" } } })).toBe(
      "speaking",
    );
  });
});
