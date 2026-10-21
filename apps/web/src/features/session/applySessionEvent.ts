import { threadStore } from "../thread/threadStore";
import type { SessionEvent } from "./contracts";

/** Routes one session event into the thread store. Every asyncapi event name is handled there. */
export function applySessionEvent(event: SessionEvent): void {
  threadStore.getState().applyEvent(event);
}
