import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

import type {
  ListenerEvent,
  ListenerSession,
  SpeechToText,
  VoiceErrorReason,
  VoiceListener,
} from "../voice/ports";
import { VoiceError } from "../voice/ports";

export type DictationState = "idle" | "listening" | "transcribing";

/** The voice engine pieces dictation needs; created on first use so the page loads no audio code until asked. */
export interface DictationPorts {
  readonly listener: VoiceListener;
  readonly stt: SpeechToText;
}

export interface DictationOptions {
  readonly lang: string;
  /** Receives each piece of text heard. */
  readonly onText: (text: string) => void;
  /** Builds the ports on first use; the default wires the app's voice engine. */
  readonly createPorts?: () => Promise<DictationPorts>;
}

export interface Dictation {
  readonly state: DictationState;
  readonly error: VoiceErrorReason | null;
  readonly toggle: () => void;
}

async function defaultPorts(): Promise<DictationPorts> {
  const [{ pickListener, probeSpeechSupport }, { createServerStt }] = await Promise.all([
    import("../voice/defaultPorts"),
    import("../voice/serverSpeech"),
  ]);
  return { listener: pickListener(probeSpeechSupport()), stt: createServerStt() };
}

function reasonOf(error: unknown): VoiceErrorReason {
  return error instanceof VoiceError ? error.reason : "unavailable";
}

/** Where a finished transcription goes: the hook's state and the latest text callback. */
interface TranscriptSinks {
  readonly setState: (state: DictationState) => void;
  readonly setError: (error: VoiceErrorReason | null) => void;
  readonly latest: RefObject<(text: string) => void>;
}

/** Has the server write down the captured audio, then hands the text on or records why it failed. */
function transcribe(
  stt: SpeechToText,
  input: Parameters<SpeechToText["transcribe"]>[0],
  sinks: TranscriptSinks,
): void {
  stt.transcribe(input).then(
    (transcript) => {
      sinks.setState("idle");
      sinks.latest.current(transcript.text);
    },
    (failure: unknown) => {
      sinks.setState("idle");
      sinks.setError(reasonOf(failure));
    },
  );
}

/**
 * One utterance of dictation into a text field: the browser recognizer hands back text, the microphone listener
 * hands back audio that the server writes down. Either way the session stops after the first result.
 */
export function useDictation({
  lang,
  onText,
  createPorts = defaultPorts,
}: DictationOptions): Dictation {
  const [state, setState] = useState<DictationState>("idle");
  const [error, setError] = useState<VoiceErrorReason | null>(null);
  const session = useRef<ListenerSession | null>(null);
  const ports = useRef<DictationPorts | null>(null);
  const latest = useRef(onText);
  latest.current = onText;

  const stop = useCallback(() => {
    session.current?.stop();
    session.current = null;
  }, []);

  const handle = useCallback(
    (event: ListenerEvent, stt: SpeechToText) => {
      if (event.type === "TRANSCRIPT") {
        stop();
        setState("idle");
        latest.current(event.text);
      } else if (event.type === "AUDIO") {
        stop();
        setState("transcribing");
        transcribe(stt, { audio: event.audio, lang }, { setState, setError, latest });
      } else if (event.type === "LISTENER_FAILED") {
        stop();
        setState("idle");
        setError(event.reason);
      }
    },
    [lang, stop],
  );

  const start = useCallback(async () => {
    setError(null);
    setState("listening");
    try {
      ports.current ??= await createPorts();
      const { listener, stt } = ports.current;
      session.current = listener.start(lang, (event) => {
        handle(event, stt);
      });
    } catch (failure) {
      setState("idle");
      setError(reasonOf(failure));
    }
  }, [createPorts, handle, lang]);

  const toggle = useCallback(() => {
    if (state === "listening") {
      stop();
      setState("idle");
    } else if (state === "idle") {
      void start();
    }
  }, [start, state, stop]);

  useEffect(() => stop, [stop]);

  return { state, error, toggle };
}
