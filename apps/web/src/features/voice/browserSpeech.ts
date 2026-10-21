// Browser speech adapters (SPEC-16, ADR-022). The Web Speech recognizer is a transcript-based
// listener; speechSynthesis is the browser TTS. Both are injected, so they run without a browser
// engine in tests. While the tutor plays, the recognizer's results and speech starts are dropped,
// so the tutor's own voice cannot become a learner turn (see ADR-040 on echo and barge-in).
import {
  VoiceError,
  type ListenerEvent,
  type ListenerSession,
  type TextToSpeech,
  type VoiceErrorReason,
  type VoiceListener,
} from "./ports";

export interface RecognitionAlternativeLike {
  readonly transcript: string;
  /** 0 when the engine does not report a confidence (several browsers do this). */
  readonly confidence: number;
}

export interface RecognitionResultLike {
  readonly isFinal: boolean;
  readonly [index: number]: RecognitionAlternativeLike | undefined;
}

export interface RecognitionEventLike {
  readonly resultIndex: number;
  readonly results: ArrayLike<RecognitionResultLike | undefined>;
}

/** The subset of SpeechRecognition the listener uses. */
export interface RecognizerLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onspeechstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { readonly error: string }) => void) | null;
  start(): void;
  stop(): void;
}

/** The subset of speechSynthesis the TTS uses. */
export interface SynthLike {
  speak(utterance: SpeechSynthesisUtterance): void;
  cancel(): void;
}

export type UtteranceFactory = (text: string, lang: string) => SpeechSynthesisUtterance;

interface SpeechGlobals {
  readonly SpeechRecognition?: new () => RecognizerLike;
  readonly webkitSpeechRecognition?: new () => RecognizerLike;
}

/** A recognizer from the browser, or null when the Web Speech API is missing. */
export function defaultRecognizer(): RecognizerLike | null {
  const globals = globalThis as unknown as SpeechGlobals;
  const Ctor = globals.SpeechRecognition ?? globals.webkitSpeechRecognition;
  return Ctor === undefined ? null : new Ctor();
}

/** The browser's speechSynthesis, or null when it is missing. */
export function browserSynth(): SynthLike | null {
  return typeof window !== "undefined" && "speechSynthesis" in window
    ? window.speechSynthesis
    : null;
}

export function defaultUtterance(text: string, lang: string): SpeechSynthesisUtterance {
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  return utterance;
}

/** A function call, so the check is not narrowed away after an earlier test of the same property. */
function isAborted(signal: AbortSignal): boolean {
  return signal.aborted;
}

/** Final results only, trimmed, skipping empty ones. A zero confidence is reported as unknown. */
function transcriptsOf(event: RecognitionEventLike): ListenerEvent[] {
  const events: ListenerEvent[] = [];
  for (let index = event.resultIndex; index < event.results.length; index += 1) {
    const result = event.results[index];
    const best = result?.[0];
    if (result?.isFinal !== true || best === undefined) {
      continue;
    }
    const text = best.transcript.trim();
    if (text !== "") {
      events.push({
        type: "TRANSCRIPT",
        text,
        ...(best.confidence > 0 ? { confidence: best.confidence } : {}),
      });
    }
  }
  return events;
}

/** Recognizer errors that end listening, mapped to a reason. Null means the error is ignored. */
function reasonForRecognizerError(code: string): VoiceErrorReason | null {
  switch (code) {
    case "no-speech":
    case "aborted":
      return null;
    case "not-allowed":
    case "service-not-allowed":
      return "denied";
    default:
      return "unavailable";
  }
}

interface ListenState {
  playing: boolean;
  running: boolean;
}

function wireRecognizer(
  recognizer: RecognizerLike,
  state: ListenState,
  emit: (event: ListenerEvent) => void,
): (reason: VoiceErrorReason) => void {
  const fail = (reason: VoiceErrorReason): void => {
    state.running = false;
    emit({ type: "LISTENER_FAILED", reason });
  };
  recognizer.continuous = true;
  recognizer.interimResults = false;
  recognizer.onspeechstart = () => {
    if (!state.playing) {
      emit({ type: "SPEECH_START" });
    }
  };
  recognizer.onresult = (event) => {
    if (state.playing) {
      return;
    }
    for (const transcript of transcriptsOf(event)) {
      emit(transcript);
    }
  };
  // Browsers end continuous recognition after silence; restart unless the session was stopped.
  recognizer.onend = () => {
    if (!state.running) {
      return;
    }
    try {
      recognizer.start();
    } catch {
      fail("unavailable");
    }
  };
  recognizer.onerror = (event) => {
    const reason = reasonForRecognizerError(event.error);
    if (reason !== null) {
      fail(reason);
    }
  };
  return fail;
}

/**
 * Transcript-based listener on the Web Speech recognizer. `factory` is injected; the default returns
 * null in browsers without the API, which reports LISTENER_FAILED("unsupported").
 */
export function createBrowserListener(
  factory: () => RecognizerLike | null = defaultRecognizer,
): VoiceListener {
  return {
    start(lang, emit): ListenerSession {
      const recognizer = factory();
      if (recognizer === null) {
        emit({ type: "LISTENER_FAILED", reason: "unsupported" });
        return { stop: () => undefined, setPlaying: () => undefined };
      }
      const state: ListenState = { playing: false, running: true };
      const fail = wireRecognizer(recognizer, state, emit);
      recognizer.lang = lang;
      try {
        recognizer.start();
      } catch {
        fail("unavailable");
      }
      return {
        stop() {
          state.running = false;
          recognizer.onresult = null;
          recognizer.onspeechstart = null;
          recognizer.onend = null;
          recognizer.onerror = null;
          recognizer.stop();
        },
        setPlaying(playing) {
          state.playing = playing;
        },
      };
    },
  };
}

/** Maps a speechSynthesis error code. Undefined means the utterance ended on purpose (barge-in). */
function ttsFailure(code: string): VoiceError | undefined {
  if (code === "interrupted" || code === "canceled") {
    return undefined;
  }
  if (code === "not-allowed") {
    return new VoiceError("denied", "speech synthesis was blocked");
  }
  return new VoiceError("unavailable", "speech synthesis failed");
}

/**
 * Browser TTS on speechSynthesis. Resolves when the utterance ends, or when the signal aborts
 * (the engine is cancelled then). A cancel after the utterance has ended is never sent, so it
 * cannot stop the next sentence.
 */
export function createBrowserTts(
  synth: SynthLike | null,
  createUtterance: UtteranceFactory = defaultUtterance,
): TextToSpeech {
  return {
    speak(input, signal, onStart) {
      if (synth === null) {
        return Promise.reject(new VoiceError("unsupported", "speech synthesis is not available"));
      }
      const engine = synth;
      if (isAborted(signal)) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve, reject) => {
        const utterance = createUtterance(input.text, input.lang);
        const scope = new AbortController();
        let settled = false;
        const finish = (error?: VoiceError): void => {
          if (settled) {
            return;
          }
          settled = true;
          scope.abort();
          if (error === undefined) {
            resolve();
          } else {
            reject(error);
          }
        };
        utterance.onstart = () => {
          onStart();
        };
        utterance.onend = () => {
          finish();
        };
        utterance.onerror = (event) => {
          finish(ttsFailure(event.error));
        };
        signal.addEventListener(
          "abort",
          () => {
            if (!settled) {
              engine.cancel();
              finish();
            }
          },
          { signal: scope.signal },
        );
        engine.speak(utterance);
      });
    },
  };
}
