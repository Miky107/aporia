import { postFocus, postPin, turnApi } from "../session/api";
import { conversationStore } from "../session/conversation/conversationStore";
import { createEvidenceEmitter } from "../session/evidenceEmitter";
import { submitControlChange } from "../session/submitControlChange";
import type { ControlChange } from "../session/submitControlChange";
import { threadLang } from "../thread/threadLang";
import { threadStore } from "../thread/threadStore";

const evidence = createEvidenceEmitter((change) => {
  const lang = threadLang(threadStore.getState().items);
  void submitControlChange(change, { api: turnApi, conversation: conversationStore, lang });
});

/** Runs a server notification for a moment; skipped before a session exists, never rejects. */
function notifyServer(send: (sessionId: string) => Promise<void>): void {
  const { sessionId } = conversationStore.getState();
  if (sessionId !== null) {
    send(sessionId).catch(() => undefined);
  }
}

/** Records that the learner looked at a figure (ADR-018). */
export function focusMoment(momentId: string): void {
  notifyServer((sessionId) => postFocus(sessionId, momentId));
}

/**
 * Moves a control: the figure re-renders at once. A learner's move is evidence, debounced per control. A stop that
 * playback reaches on its own only moves the figure; the stepper sends the stop it ends on as the learner's change.
 */
export function changeParam(change: ControlChange, playback = false): void {
  threadStore.getState().setParam(change.momentId, change.param, change.value);
  if (!playback) evidence.emit(change);
}

/** Pins a figure locally at once, then tells the server. */
export function pinMoment(momentId: string): void {
  threadStore.getState().markPinned(momentId);
  notifyServer((sessionId) => postPin(sessionId, momentId));
}
