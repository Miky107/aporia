import type { SessionEvent } from "../session/contracts";
import { handlers } from "./eventHandlers";
import type { ThreadData } from "./threadTypes";

type AnyHandler = (data: ThreadData, event: SessionEvent) => ThreadData;

/**
 * Applies one session event. Events at or below lastSeq were already applied (replay after a
 * reconnect) and leave the thread untouched.
 */
export function reduceThreadEvent(data: ThreadData, event: SessionEvent): ThreadData {
  if (data.lastSeq !== null && event.seq <= data.lastSeq) {
    return data;
  }
  // The table is keyed by event name, so each handler receives its own event type at runtime.
  const handler = handlers[event.name] as AnyHandler;
  return { ...handler(data, event), lastSeq: event.seq };
}
