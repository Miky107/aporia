// React binding for the voice machine (SPEC-16, ADR-022). The actor is created in an effect, so a
// StrictMode remount gets a fresh actor, and it is stopped on unmount. A change of lang or ports
// restarts the session. onTurn is read through a ref, so a new callback does not restart it.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createActor, type Actor } from "xstate";

import type { VoiceErrorReason } from "./ports";
import {
  voiceMachine,
  voicePhase,
  type VoiceEmitted,
  type VoicePhase,
  type VoicePorts,
} from "./voiceMachine";

type VoiceActor = Actor<typeof voiceMachine>;

export interface UseVoiceOptions {
  readonly lang: string;
  readonly ports: VoicePorts;
  /** A finished learner utterance, ready to be submitted with buildVoiceUtterance. */
  readonly onTurn: (turn: VoiceEmitted) => void;
  readonly clock?: (() => number) | undefined;
}

export interface UseVoice {
  readonly phase: VoicePhase;
  readonly hearing: boolean;
  readonly error: VoiceErrorReason | null;
  readonly start: () => void;
  readonly stop: () => void;
  /** Queues one tutor sentence to be spoken. Ignored while voice is off. */
  readonly speak: (text: string) => void;
  /** Tells the machine the tutor has finished its reply to the current turn. */
  readonly tutorDone: () => void;
}

export function useVoice(options: UseVoiceOptions): UseVoice {
  const { lang, ports, clock } = options;
  const onTurnRef = useRef(options.onTurn);
  useEffect(() => {
    onTurnRef.current = options.onTurn;
  });

  const [actor, setActor] = useState<VoiceActor | null>(null);
  useEffect(() => {
    const next = createActor(voiceMachine, { input: { lang, ports, clock } });
    next.on("turn", (turn) => {
      onTurnRef.current(turn);
    });
    next.start();
    setActor(next);
    return () => {
      next.stop();
      setActor(null);
    };
  }, [lang, ports, clock]);

  const subscribe = useCallback(
    (notify: () => void) => {
      const subscription = actor?.subscribe(notify);
      return () => {
        subscription?.unsubscribe();
      };
    },
    [actor],
  );
  const snapshot = useSyncExternalStore(subscribe, () => actor?.getSnapshot() ?? null);

  const start = useCallback(() => {
    actor?.send({ type: "START" });
  }, [actor]);
  const stop = useCallback(() => {
    actor?.send({ type: "STOP" });
  }, [actor]);
  const speak = useCallback(
    (text: string) => {
      actor?.send({ type: "SPEAK", text });
    },
    [actor],
  );
  const tutorDone = useCallback(() => {
    actor?.send({ type: "TUTOR_DONE" });
  }, [actor]);

  return {
    phase: snapshot === null ? "idle" : voicePhase(snapshot),
    hearing: snapshot?.context.hearing ?? false,
    error: snapshot?.context.error ?? null,
    start,
    stop,
    speak,
    tutorDone,
  };
}
