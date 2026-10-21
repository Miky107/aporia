import { describe, expect, it, vi } from "vitest";
import { VoiceError, type ListenerEvent, type ListenerSession } from "./ports";
import {
  type RecognitionEventLike,
  type RecognitionResultLike,
  type RecognizerLike,
  type SynthLike,
  createBrowserListener,
  createBrowserTts,
  defaultRecognizer,
} from "./browserSpeech";

class FakeRecognizer implements RecognizerLike {
  continuous = false;
  interimResults = true;
  lang = "";
  onresult: ((event: RecognitionEventLike) => void) | null = null;
  onspeechstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { readonly error: string }) => void) | null = null;
  starts = 0;
  stops = 0;
  failNextStart = false;

  start(): void {
    if (this.failNextStart) {
      this.failNextStart = false;
      throw new Error("InvalidStateError");
    }
    this.starts += 1;
  }

  stop(): void {
    this.stops += 1;
  }
}

function resultOf(
  isFinal: boolean,
  ...alternatives: { transcript: string; confidence: number }[]
): RecognitionResultLike {
  return Object.assign(alternatives, { isFinal });
}

function eventOf(resultIndex: number, results: RecognitionResultLike[]): RecognitionEventLike {
  return { resultIndex, results };
}

function listenerWith(recognizer: RecognizerLike | null): {
  events: ListenerEvent[];
  start: () => ListenerSession;
} {
  const events: ListenerEvent[] = [];
  return {
    events,
    start: () => createBrowserListener(() => recognizer).start("es", (event) => events.push(event)),
  };
}

describe("createBrowserListener", () => {
  it("configures a continuous, final-only recognizer for the language and starts it", () => {
    const recognizer = new FakeRecognizer();
    listenerWith(recognizer).start();
    expect(recognizer.continuous).toBe(true);
    expect(recognizer.interimResults).toBe(false);
    expect(recognizer.lang).toBe("es");
    expect(recognizer.starts).toBe(1);
  });

  it("emits trimmed final transcripts and reports a zero confidence as unknown", () => {
    const recognizer = new FakeRecognizer();
    const { events, start } = listenerWith(recognizer);
    start();
    recognizer.onresult?.(eventOf(0, [resultOf(true, { transcript: "hola", confidence: 0.9 })]));
    recognizer.onresult?.(
      eventOf(0, [resultOf(true, { transcript: "  buenas  ", confidence: 0 })]),
    );
    expect(events).toStrictEqual([
      { type: "TRANSCRIPT", text: "hola", confidence: 0.9 },
      { type: "TRANSCRIPT", text: "buenas" },
    ]);
  });

  it("skips interim results and blank transcripts", () => {
    const recognizer = new FakeRecognizer();
    const { events, start } = listenerWith(recognizer);
    start();
    recognizer.onresult?.(eventOf(0, [resultOf(false, { transcript: "ho", confidence: 0.5 })]));
    recognizer.onresult?.(eventOf(0, [resultOf(true, { transcript: "   ", confidence: 0.5 })]));
    expect(events).toStrictEqual([]);
  });
});

describe("createBrowserListener while the tutor plays and on errors", () => {
  it("ignores speech starts and results while the tutor plays, then listens again", () => {
    const recognizer = new FakeRecognizer();
    const { events, start } = listenerWith(recognizer);
    const session = start();
    session.setPlaying(true);
    recognizer.onspeechstart?.();
    recognizer.onresult?.(eventOf(0, [resultOf(true, { transcript: "eco", confidence: 0.8 })]));
    expect(events).toStrictEqual([]);
    session.setPlaying(false);
    recognizer.onspeechstart?.();
    // The list keeps the earlier (ignored) result; resultIndex points at the new one.
    recognizer.onresult?.(
      eventOf(1, [
        resultOf(true, { transcript: "eco", confidence: 0.8 }),
        resultOf(true, { transcript: "ya", confidence: 0.8 }),
      ]),
    );
    expect(events).toStrictEqual([
      { type: "SPEECH_START" },
      { type: "TRANSCRIPT", text: "ya", confidence: 0.8 },
    ]);
  });

  it("restarts the recognizer when the browser ends it, but not after stop", () => {
    const recognizer = new FakeRecognizer();
    const session = listenerWith(recognizer).start();
    recognizer.onend?.();
    expect(recognizer.starts).toBe(2);
    session.stop();
    expect(recognizer.stops).toBe(1);
    recognizer.onend?.();
    expect(recognizer.starts).toBe(2);
  });
});

describe("createBrowserListener error reporting", () => {
  it("reports denied when recognition is not allowed", () => {
    const recognizer = new FakeRecognizer();
    const { events, start } = listenerWith(recognizer);
    start();
    recognizer.onerror?.({ error: "not-allowed" });
    expect(events).toStrictEqual([{ type: "LISTENER_FAILED", reason: "denied" }]);
  });

  it("ignores no-speech and aborted errors", () => {
    const recognizer = new FakeRecognizer();
    const { events, start } = listenerWith(recognizer);
    start();
    recognizer.onerror?.({ error: "no-speech" });
    recognizer.onerror?.({ error: "aborted" });
    expect(events).toStrictEqual([]);
  });

  it("reports unavailable for other recognizer errors and stops restarting", () => {
    const recognizer = new FakeRecognizer();
    const { events, start } = listenerWith(recognizer);
    start();
    recognizer.onerror?.({ error: "network" });
    recognizer.onend?.();
    expect(events).toStrictEqual([{ type: "LISTENER_FAILED", reason: "unavailable" }]);
    expect(recognizer.starts).toBe(1);
  });

  it("reports unavailable when the recognizer cannot restart", () => {
    const recognizer = new FakeRecognizer();
    const { events, start } = listenerWith(recognizer);
    start();
    recognizer.failNextStart = true;
    recognizer.onend?.();
    expect(events).toStrictEqual([{ type: "LISTENER_FAILED", reason: "unavailable" }]);
  });

  it("reports unsupported when no recognizer can be created", () => {
    const { events, start } = listenerWith(null);
    start();
    expect(events).toStrictEqual([{ type: "LISTENER_FAILED", reason: "unsupported" }]);
  });

  it("has no recognizer in environments without the Web Speech API", () => {
    expect(defaultRecognizer()).toBeNull();
  });
});

interface FakeUtterance {
  text: string;
  lang: string;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { readonly error: string }) => void) | null;
}

function fakeSynth(): { synth: SynthLike; spoken: FakeUtterance[] } {
  const spoken: FakeUtterance[] = [];
  const synth: SynthLike = {
    speak: (utterance) => {
      spoken.push(utterance as unknown as FakeUtterance);
    },
    cancel: () => undefined,
  };
  return { synth, spoken };
}

function utteranceFactory(
  utterances: FakeUtterance[],
): (text: string, lang: string) => SpeechSynthesisUtterance {
  return (text, lang) => {
    const utterance: FakeUtterance = { text, lang, onstart: null, onend: null, onerror: null };
    utterances.push(utterance);
    return utterance as unknown as SpeechSynthesisUtterance;
  };
}

async function reasonOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "resolved";
  } catch (error) {
    return error instanceof VoiceError ? error.reason : `not a VoiceError: ${String(error)}`;
  }
}

describe("createBrowserTts", () => {
  it("speaks the text in the requested language and reports the start", async () => {
    const { synth, spoken } = fakeSynth();
    const utterances: FakeUtterance[] = [];
    const tts = createBrowserTts(synth, utteranceFactory(utterances));
    const onStart = vi.fn();
    const done = tts.speak({ text: "Hola", lang: "es" }, new AbortController().signal, onStart);
    expect(utterances[0]).toMatchObject({ text: "Hola", lang: "es" });
    expect(spoken).toHaveLength(1);
    utterances[0]?.onstart?.();
    expect(onStart).toHaveBeenCalledTimes(1);
    utterances[0]?.onend?.();
    await expect(done).resolves.toBeUndefined();
  });

  it("cancels the engine when the signal aborts and resolves", async () => {
    const { synth } = fakeSynth();
    const cancel = vi.spyOn(synth, "cancel");
    const utterances: FakeUtterance[] = [];
    const controller = new AbortController();
    const done = createBrowserTts(synth, utteranceFactory(utterances)).speak(
      { text: "Hola", lang: "es" },
      controller.signal,
      vi.fn(),
    );
    controller.abort();
    await expect(done).resolves.toBeUndefined();
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});

describe("createBrowserTts cancellation", () => {
  it("does not cancel after the utterance already ended, so the next sentence is not cut", async () => {
    const { synth } = fakeSynth();
    const cancel = vi.spyOn(synth, "cancel");
    const utterances: FakeUtterance[] = [];
    const controller = new AbortController();
    const done = createBrowserTts(synth, utteranceFactory(utterances)).speak(
      { text: "Hola", lang: "es" },
      controller.signal,
      vi.fn(),
    );
    utterances[0]?.onend?.();
    await done;
    controller.abort();
    expect(cancel).not.toHaveBeenCalled();
  });

  it("resolves quietly for an interrupted or canceled utterance", async () => {
    for (const code of ["interrupted", "canceled"]) {
      const { synth } = fakeSynth();
      const utterances: FakeUtterance[] = [];
      const done = createBrowserTts(synth, utteranceFactory(utterances)).speak(
        { text: "Hola", lang: "es" },
        new AbortController().signal,
        vi.fn(),
      );
      utterances[0]?.onerror?.({ error: code });
      await expect(done).resolves.toBeUndefined();
    }
  });
});

describe("createBrowserTts errors", () => {
  it("maps a blocked utterance to denied and other engine failures to unavailable", async () => {
    const blocked: FakeUtterance[] = [];
    const failed: FakeUtterance[] = [];
    const first = createBrowserTts(fakeSynth().synth, utteranceFactory(blocked)).speak(
      { text: "a", lang: "es" },
      new AbortController().signal,
      vi.fn(),
    );
    blocked[0]?.onerror?.({ error: "not-allowed" });
    expect(await reasonOf(first)).toBe("denied");
    const second = createBrowserTts(fakeSynth().synth, utteranceFactory(failed)).speak(
      { text: "a", lang: "es" },
      new AbortController().signal,
      vi.fn(),
    );
    failed[0]?.onerror?.({ error: "synthesis-failed" });
    expect(await reasonOf(second)).toBe("unavailable");
  });

  it("does not speak when the signal is already aborted", async () => {
    const { synth, spoken } = fakeSynth();
    const controller = new AbortController();
    controller.abort();
    await expect(
      createBrowserTts(synth, utteranceFactory([])).speak(
        { text: "a", lang: "es" },
        controller.signal,
        vi.fn(),
      ),
    ).resolves.toBeUndefined();
    expect(spoken).toHaveLength(0);
  });

  it("rejects as unsupported when there is no speech synthesis", async () => {
    const tts = createBrowserTts(null);
    expect(
      await reasonOf(tts.speak({ text: "a", lang: "es" }, new AbortController().signal, vi.fn())),
    ).toBe("unsupported");
  });
});
