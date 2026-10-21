// Connects the voice engine to the conversation (ADR-040 §2). A spoken turn goes through the same submit as a typed
// one, flagged as voice; only then is the tutor's reply read aloud, one sentence at a time as it streams. Typed
// turns stay silent even while voice is on.
import { useCallback, useEffect, useMemo, useRef } from "react";

import type { VoiceTurnInfo } from "../session/submitLearnerTurn";
import { threadLang } from "../thread/threadLang";
import type { ThreadItem, TutorItem } from "../thread/threadTypes";
import { createDefaultVoicePorts } from "./defaultPorts";
import { takeSentences } from "./speakSentences";
import { useVoice, type UseVoice } from "./useVoice";
import type { VoiceEmitted, VoicePorts } from "./voiceMachine";

export interface UseVoiceTurnsOptions {
  readonly items: readonly ThreadItem[];
  /** Submits a finished spoken turn, flagged as voice. */
  readonly onTurn: (text: string, voice: VoiceTurnInfo) => void;
  /** Tests inject ports; the app uses the browser ones. */
  readonly ports?: VoicePorts;
}

/** The tutor turn that answers a spoken turn: the first tutor item after the ones that existed when it was sent. */
export function replyTo(items: readonly ThreadItem[], tutorsBefore: number): TutorItem | null {
  const tutors = items.filter((item): item is TutorItem => item.kind === "tutor");
  return tutors[tutorsBefore] ?? null;
}

interface PendingReply {
  readonly tutorsBefore: number;
  readonly spoken: number;
}

export function useVoiceTurns(options: UseVoiceTurnsOptions): UseVoice {
  const { items, onTurn } = options;
  const ports = useMemo(() => options.ports ?? createDefaultVoicePorts(), [options.ports]);
  const pending = useRef<PendingReply | null>(null);
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  });

  const handleTurn = useCallback(
    (turn: VoiceEmitted) => {
      pending.current = {
        tutorsBefore: itemsRef.current.filter((item) => item.kind === "tutor").length,
        spoken: 0,
      };
      onTurn(turn.text, { interrupted: turn.interrupted, sttConfidence: turn.sttConfidence });
    },
    [onTurn],
  );
  const voice = useVoice({ lang: threadLang(items), ports, onTurn: handleTurn });

  const { speak, tutorDone } = voice;
  useEffect(() => {
    const current = pending.current;
    if (current === null) return;
    const reply = replyTo(items, current.tutorsBefore);
    if (reply === null) return;
    const batch = takeSentences(reply.text, current.spoken, reply.done);
    for (const sentence of batch.sentences) speak(sentence);
    pending.current = reply.done ? null : { ...current, spoken: batch.next };
    if (reply.done) tutorDone();
  }, [items, speak, tutorDone]);

  return voice;
}
