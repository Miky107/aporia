// The voice ports the app injects (ADR-040 §3). The browser engine needs no server and no key, so it wins when the
// Web Speech API exists; otherwise the microphone goes through the server STT and the server speaks. The choice
// is made per capability: a browser may recognise speech but have no synthesis voice, or the other way round.
import {
  createBrowserListener,
  createBrowserTts,
  browserSynth,
  defaultRecognizer,
} from "./browserSpeech";
import { openBrowserCapture } from "./captureWorklet";
import { createMicListener } from "./micCapture";
import type { SpeechToText, TextToSpeech, VoiceListener } from "./ports";
import {
  browserAudioDeps,
  createAudioElementPlayer,
  createLatencyReporter,
  createServerStt,
  createServerTts,
} from "./serverSpeech";
import type { VoicePorts } from "./voiceMachine";

export interface SpeechSupport {
  readonly recognizer: boolean;
  readonly synth: boolean;
}

/** What the browser can do on its own, probed once. */
export function probeSpeechSupport(): SpeechSupport {
  return { recognizer: defaultRecognizer() !== null, synth: browserSynth() !== null };
}

export function pickListener(support: SpeechSupport): VoiceListener {
  return support.recognizer
    ? createBrowserListener()
    : createMicListener({ openCapture: openBrowserCapture() });
}

export function pickTts(support: SpeechSupport): TextToSpeech {
  return support.synth
    ? createBrowserTts(browserSynth())
    : createServerTts({ player: createAudioElementPlayer(browserAudioDeps()) });
}

/** The server STT is always wired: the mic listener uses it, and the browser listener never calls it. */
export function createDefaultVoicePorts(support: SpeechSupport = probeSpeechSupport()): VoicePorts {
  const stt: SpeechToText = createServerStt();
  return {
    listener: pickListener(support),
    stt,
    tts: pickTts(support),
    latency: createLatencyReporter(),
  };
}
