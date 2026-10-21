// Voice turn machine (SPEC-16, ADR-022). While the voice session is active, two regions run:
//   turn:   listening -> transcribing -> awaitingTutor -> listening
//   speech: quiet <-> playing, one tutor sentence at a time
// The listener and both engines are injected through the input. A finished learner utterance is
// emitted as "turn"; the host builds the UtteranceRequest (buildVoiceUtterance) and submits it.
// The host feeds the tutor's reply back as SPEAK (one sentence each) and TUTOR_DONE.
// A barge-in cuts the tutor, drops the rest of its reply until the next learner turn, and marks
// that turn interrupted. Callbacks from a cut sentence or a closed listener are gated, so a late
// result cannot advance the queue.
import { assertEvent, assign, emit, fromCallback, fromPromise, sendTo, setup } from "xstate";
import type { StateValue } from "xstate";

import {
  VoiceError,
  type AudioBytes,
  type LatencyStage,
  type SpeechToText,
  type TextToSpeech,
  type Transcript,
  type VoiceErrorReason,
  type VoiceListener,
} from "./ports";

export type VoicePhase =
  "idle" | "listening" | "transcribing" | "awaitingTutor" | "speaking" | "failed";

export interface LatencySink {
  report(sample: {
    readonly stage: LatencyStage;
    readonly ms: number;
    readonly turnId: string;
  }): void;
}

export interface VoicePorts {
  readonly listener: VoiceListener;
  readonly stt: SpeechToText;
  readonly tts: TextToSpeech;
  readonly latency?: LatencySink | undefined;
}

export interface VoiceMachineInput {
  readonly lang: string;
  readonly ports: VoicePorts;
  /** Monotonic milliseconds for the latency stages. Defaults to performance.now(). */
  readonly clock?: (() => number) | undefined;
}

export interface PendingTurn {
  readonly text: string;
  readonly confidence?: number | undefined;
}

export interface VoiceMachineContext {
  readonly lang: string;
  readonly ports: VoicePorts;
  readonly clock: () => number;
  /** Tutor sentences waiting to play; the head is playing or about to. */
  readonly queue: readonly string[];
  readonly hearing: boolean;
  /** Set by a barge-in and carried by the next learner turn. */
  readonly interrupted: boolean;
  /** After a barge-in, tutor sentences are dropped until the next learner turn is handed over. */
  readonly dropSpeech: boolean;
  readonly tutorDone: boolean;
  readonly pendingTurn: PendingTurn | null;
  readonly sttStartedAt: number;
  readonly turnStartedAt: number;
  readonly turnSeq: number;
  readonly firstTokenReported: boolean;
  readonly firstAudioReported: boolean;
  readonly error: VoiceErrorReason | null;
}

export type VoiceEvent =
  | { readonly type: "START" }
  | { readonly type: "STOP" }
  | { readonly type: "SPEAK"; readonly text: string }
  | { readonly type: "TUTOR_DONE" }
  | { readonly type: "SPEECH_START" }
  | { readonly type: "AUDIO"; readonly audio: AudioBytes; readonly captureMs: number }
  | { readonly type: "TRANSCRIPT"; readonly text: string; readonly confidence?: number | undefined }
  | { readonly type: "LISTENER_FAILED"; readonly reason: VoiceErrorReason }
  | { readonly type: "TTS_STARTED" }
  | { readonly type: "TTS_DONE" }
  | { readonly type: "TTS_FAILED"; readonly reason: VoiceErrorReason }
  /** Internal: the speech region tells the listener whether tutor audio is playing. */
  | { readonly type: "PLAYING"; readonly playing: boolean };

export interface VoiceEmitted {
  readonly type: "turn";
  readonly text: string;
  readonly lang: string;
  readonly interrupted: boolean;
  readonly sttConfidence?: number | undefined;
}

interface ListenInput {
  readonly lang: string;
  readonly listener: VoiceListener;
}

interface SpeakInput {
  readonly text: string;
  readonly lang: string;
  readonly tts: TextToSpeech;
}

interface TranscribeInput {
  readonly audio: AudioBytes;
  readonly lang: string;
  readonly stt: SpeechToText;
}

const defaultClock = (): number => performance.now();

function reasonOfError(error: unknown): VoiceErrorReason {
  return error instanceof VoiceError ? error.reason : "unavailable";
}

function turnIdOf(context: VoiceMachineContext): string {
  return `t${String(context.turnSeq)}`;
}

function reportLatency(context: VoiceMachineContext, stage: LatencyStage, ms: number): void {
  context.ports.latency?.report({ stage, ms, turnId: turnIdOf(context) });
}

/** Runs the listener. Its events go to the machine until the actor stops, then nothing does. */
const listen = fromCallback<VoiceEvent, ListenInput>(({ input, sendBack, receive }) => {
  const gate = { open: true };
  const session = input.listener.start(input.lang, (event) => {
    if (gate.open) {
      sendBack(event);
    }
  });
  receive((event) => {
    if (event.type === "PLAYING") {
      session.setPlaying(event.playing);
    }
  });
  return () => {
    gate.open = false;
    session.stop();
  };
});

/** Speaks one sentence. A sentence cut by barge-in reports nothing once it has been stopped. */
const speak = fromCallback<VoiceEvent, SpeakInput>(({ input, sendBack }) => {
  const gate = { open: true };
  const controller = new AbortController();
  const send = (event: VoiceEvent): void => {
    if (gate.open) {
      sendBack(event);
    }
  };
  input.tts
    .speak({ text: input.text, lang: input.lang }, controller.signal, () => {
      send({ type: "TTS_STARTED" });
    })
    .then(
      () => {
        send({ type: "TTS_DONE" });
      },
      (error: unknown) => {
        send({ type: "TTS_FAILED", reason: reasonOfError(error) });
      },
    );
  return () => {
    gate.open = false;
    controller.abort();
  };
});

const transcribe = fromPromise<Transcript, TranscribeInput>(({ input }) =>
  input.stt.transcribe({ audio: input.audio, lang: input.lang }),
);

/**
 * Voice session machine. Ports and the clock come in through the input, so tests drive the
 * listener, the engines, and time without a browser.
 */
export const voiceMachine = setup({
  types: {
    context: {} as VoiceMachineContext,
    events: {} as VoiceEvent,
    emitted: {} as VoiceEmitted,
    input: {} as VoiceMachineInput,
  },
  actors: { listen, speak, transcribe },
  guards: {
    hasTranscript: ({ event }) => {
      assertEvent(event, "TRANSCRIPT");
      return event.text.trim() !== "";
    },
    acceptsSpeech: ({ context, event }) => {
      assertEvent(event, "SPEAK");
      return !context.dropSpeech && event.text.trim() !== "";
    },
    tutorFinished: ({ context }) => context.tutorDone && context.queue.length === 0,
    hasMoreSpeech: ({ context }) => context.queue.length > 1,
  },
  actions: {
    resetSession: assign({
      queue: [],
      hearing: false,
      interrupted: false,
      dropSpeech: false,
      tutorDone: false,
      pendingTurn: null,
      error: null,
    }),
    setTutorDone: assign({ tutorDone: true }),
    markHearing: assign({ hearing: true }),
    beginUtterance: assign(({ context }) => ({
      turnSeq: context.turnSeq + 1,
      hearing: false,
      error: null,
    })),
    reportCapture: ({ context, event }) => {
      assertEvent(event, "AUDIO");
      reportLatency(context, "capture", event.captureMs);
    },
    markSttStart: assign({ sttStartedAt: ({ context }) => context.clock() }),
    reportStt: ({ context }) => {
      reportLatency(context, "stt", context.clock() - context.sttStartedAt);
    },
    pendTranscript: assign(({ event }) => {
      assertEvent(event, "TRANSCRIPT");
      return {
        pendingTurn: {
          text: event.text.trim(),
          ...(event.confidence === undefined ? {} : { confidence: event.confidence }),
        },
      };
    }),
    emitTurn: emit(({ context }) => {
      const pending = context.pendingTurn;
      return {
        type: "turn" as const,
        text: pending?.text ?? "",
        lang: context.lang,
        interrupted: context.interrupted,
        ...(pending?.confidence === undefined ? {} : { sttConfidence: pending.confidence }),
      };
    }),
    startTurn: assign(({ context }) => ({
      turnStartedAt: context.clock(),
      firstTokenReported: false,
      firstAudioReported: false,
      tutorDone: false,
      dropSpeech: false,
      interrupted: false,
      pendingTurn: null,
    })),
    enqueueSpeech: assign({
      queue: ({ context, event }) => {
        assertEvent(event, "SPEAK");
        return [...context.queue, event.text.trim()];
      },
    }),
    shiftQueue: assign({ queue: ({ context }) => context.queue.slice(1) }),
    bargeIn: assign({ interrupted: true, dropSpeech: true, queue: [] }),
    reportFirstToken: ({ context }) => {
      if (!context.firstTokenReported) {
        reportLatency(context, "first_token", context.clock() - context.turnStartedAt);
      }
    },
    markFirstToken: assign({ firstTokenReported: true }),
    reportFirstAudio: ({ context }) => {
      if (!context.firstAudioReported) {
        reportLatency(context, "first_audio", context.clock() - context.turnStartedAt);
      }
    },
    markFirstAudio: assign({ firstAudioReported: true }),
    recordTtsError: assign({
      error: ({ event }) => {
        assertEvent(event, "TTS_FAILED");
        return event.reason;
      },
    }),
    recordListenerError: assign({
      hearing: false,
      error: ({ event }) => {
        assertEvent(event, "LISTENER_FAILED");
        return event.reason;
      },
    }),
  },
}).createMachine({
  id: "voice",
  context: ({ input }) => ({
    lang: input.lang,
    ports: input.ports,
    clock: input.clock ?? defaultClock,
    queue: [],
    hearing: false,
    interrupted: false,
    dropSpeech: false,
    tutorDone: false,
    pendingTurn: null,
    sttStartedAt: 0,
    turnStartedAt: 0,
    turnSeq: 0,
    // No turn yet, so there is no first-token or first-audio latency to report.
    firstTokenReported: true,
    firstAudioReported: true,
    error: null,
  }),
  initial: "idle",
  states: {
    idle: {
      on: { START: "active" },
    },
    active: {
      type: "parallel",
      entry: "resetSession",
      invoke: {
        id: "listener",
        src: "listen",
        input: ({ context }) => ({ lang: context.lang, listener: context.ports.listener }),
      },
      on: {
        STOP: "idle",
        TUTOR_DONE: { actions: "setTutorDone" },
        LISTENER_FAILED: { target: "failed", actions: "recordListenerError" },
      },
      states: {
        turn: {
          initial: "listening",
          states: {
            listening: {
              on: {
                AUDIO: { target: "transcribing", actions: ["beginUtterance", "reportCapture"] },
                TRANSCRIPT: {
                  guard: "hasTranscript",
                  target: "awaitingTutor",
                  actions: ["beginUtterance", "pendTranscript"],
                },
              },
            },
            transcribing: {
              entry: "markSttStart",
              invoke: {
                id: "transcriber",
                src: "transcribe",
                input: ({ context, event }) => {
                  assertEvent(event, "AUDIO");
                  return { audio: event.audio, lang: context.lang, stt: context.ports.stt };
                },
                onDone: [
                  {
                    guard: ({ event }) => event.output.text.trim() !== "",
                    target: "awaitingTutor",
                    actions: [
                      assign({ pendingTurn: ({ event }) => ({ text: event.output.text.trim() }) }),
                      "reportStt",
                    ],
                  },
                  { target: "listening", actions: "reportStt" },
                ],
                onError: {
                  target: "listening",
                  actions: assign({ error: ({ event }) => reasonOfError(event.error) }),
                },
              },
            },
            awaitingTutor: {
              entry: ["emitTurn", "startTurn"],
              always: { guard: "tutorFinished", target: "listening" },
              on: {
                AUDIO: { target: "transcribing", actions: ["beginUtterance", "reportCapture"] },
                TRANSCRIPT: {
                  guard: "hasTranscript",
                  target: "awaitingTutor",
                  reenter: true,
                  actions: ["beginUtterance", "pendTranscript"],
                },
              },
            },
          },
        },
        speech: {
          initial: "quiet",
          states: {
            quiet: {
              on: {
                SPEECH_START: { actions: "markHearing" },
                SPEAK: {
                  guard: "acceptsSpeech",
                  target: "playing",
                  actions: ["enqueueSpeech", "reportFirstToken", "markFirstToken"],
                },
              },
            },
            playing: {
              entry: sendTo("listener", { type: "PLAYING", playing: true }),
              exit: sendTo("listener", { type: "PLAYING", playing: false }),
              invoke: {
                id: "speaker",
                src: "speak",
                input: ({ context }) => ({
                  text: context.queue[0] ?? "",
                  lang: context.lang,
                  tts: context.ports.tts,
                }),
              },
              on: {
                SPEECH_START: { target: "quiet", actions: ["markHearing", "bargeIn"] },
                SPEAK: {
                  guard: "acceptsSpeech",
                  actions: ["enqueueSpeech", "reportFirstToken", "markFirstToken"],
                },
                TTS_STARTED: { actions: ["reportFirstAudio", "markFirstAudio"] },
                // Reentering playing restarts the speaker with the new queue head as its input.
                TTS_DONE: [
                  {
                    guard: "hasMoreSpeech",
                    target: "playing",
                    reenter: true,
                    actions: "shiftQueue",
                  },
                  { target: "quiet", actions: "shiftQueue" },
                ],
                TTS_FAILED: [
                  {
                    guard: "hasMoreSpeech",
                    target: "playing",
                    reenter: true,
                    actions: ["recordTtsError", "shiftQueue"],
                  },
                  { target: "quiet", actions: ["recordTtsError", "shiftQueue"] },
                ],
              },
            },
          },
        },
      },
    },
    failed: {
      on: { START: "active", STOP: "idle" },
    },
  },
});

/** The phase the UI shows. Hearing is a separate flag on the context. */
export function voicePhase(snapshot: { readonly value: StateValue }): VoicePhase {
  const { value } = snapshot;
  if (typeof value === "string") {
    return value === "failed" ? "failed" : "idle";
  }
  const regions = value["active"];
  if (typeof regions !== "object") {
    return "idle";
  }
  if (regions["speech"] === "playing") {
    return "speaking";
  }
  switch (regions["turn"]) {
    case "transcribing":
      return "transcribing";
    case "awaitingTutor":
      return "awaitingTutor";
    default:
      return "listening";
  }
}
