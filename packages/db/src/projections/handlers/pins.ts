import { readString } from "../payload";
import type { Delta, EventHandler, ProjectionContext } from "../types";

const NO_PRELOAD = { knIds: [], withDependents: false, due: false } as const;

function pin(context: ProjectionContext): readonly Delta[] {
  const { event } = context;
  const momentId = readString(event.payload, "momentId");
  const name = readString(event.payload, "pinnedName");
  if (momentId === null || name === null || event.threadId === null) {
    return [];
  }
  return [{ op: "OpenPin", learnerId: event.learnerId, threadId: event.threadId, momentId, name, eventId: event.id, at: event.ts }];
}

function unpin(context: ProjectionContext): readonly Delta[] {
  const { event } = context;
  const momentId = readString(event.payload, "momentId");
  return momentId === null ? [] : [{ op: "ClosePin", learnerId: event.learnerId, momentId, eventId: event.id, at: event.ts }];
}

export const pinHandler: EventHandler = { type: "moment.pin", plan: () => NO_PRELOAD, apply: pin };
export const unpinHandler: EventHandler = { type: "moment.unpin", plan: () => NO_PRELOAD, apply: unpin };
