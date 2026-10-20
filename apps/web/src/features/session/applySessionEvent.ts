import { chatStore } from "../chat/chatStore";
import { momentStore } from "../moments/momentStore";
import type { SessionEvent } from "./contracts";

/**
 * Routes one session event into the view stores. Events without a view effect in
 * Phase 0 are ignored.
 */
export function applySessionEvent(event: SessionEvent): void {
  if (event.name === "tutor.delta") {
    chatStore.getState().appendTutorDelta(event.turnId, event.payload.text);
    return;
  }
  if (event.name === "moment.created") {
    const { id, figNumber, title } = event.payload;
    momentStore.getState().add(event.payload);
    chatStore.getState().addMomentCard({ momentId: id, figNumber, title });
    return;
  }
  if (event.name === "moment.patch") {
    const { momentId, patchSeq, ops } = event.payload;
    momentStore.getState().applyPatch(momentId, patchSeq, ops);
  }
}
