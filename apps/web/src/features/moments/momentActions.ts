import { postFocus, postPin, turnApi } from "../session/api";
import { conversationStore } from "../session/conversation/conversationStore";
import { createEvidenceEmitter } from "../session/evidenceEmitter";
import { submitControlChange } from "../session/submitControlChange";
import type { ControlChange } from "../session/submitControlChange";
import { momentStore } from "./momentStore";

const evidence = createEvidenceEmitter((change) => {
  void submitControlChange(change, { api: turnApi, conversation: conversationStore });
});

/** Runs a server notification for a moment; skipped before a session exists, never rejects. */
function notifyServer(send: (sessionId: string) => Promise<void>): void {
  const { sessionId } = conversationStore.getState();
  if (sessionId !== null) {
    send(sessionId).catch(() => undefined);
  }
}

/** Opens a past moment: the panel follows at once, the server records the focus (ADR-018). */
export function focusMoment(momentId: string): void {
  momentStore.getState().focus(momentId);
  notifyServer((sessionId) => postFocus(sessionId, momentId));
}

/** Moves a control: the figure re-renders at once, the evidence event is debounced. */
export function changeParam(change: ControlChange): void {
  momentStore.getState().setParam(change.momentId, change.param, change.value);
  evidence.emit(change);
}

export function pinMoment(momentId: string): void {
  momentStore.getState().markPinned(momentId);
  notifyServer((sessionId) => postPin(sessionId, momentId));
}
