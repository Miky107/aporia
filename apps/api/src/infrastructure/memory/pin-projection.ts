import { PINNED_NAME_MAX } from "../../domain/moment/moment.js";
import type { MomentPin } from "../../domain/moment/pin.js";
import { truncate } from "../../domain/text.js";
import type { Clock } from "../../ports/runtime.js";
import type { InternalEvent } from "../../ports/session-events.js";
import type { MemoryTables } from "./tables.js";

/** Mirrors what the db projector does for `moment.pin` / `moment.unpin`, so both backends read the same pins. */
export function createPinProjection(tables: MemoryTables, clock: Clock): (event: InternalEvent) => void {
  return (event) => {
    const momentId = event.payload["momentId"];
    if (typeof momentId !== "string") return;
    const moment = tables.moments.get(momentId);
    if (moment === undefined) return;
    const pins = tables.pins.get(moment.threadId) ?? new Map<string, MomentPin>();
    tables.pins.set(moment.threadId, pins);
    if (event.type === "moment.unpin") pins.delete(momentId);
    if (event.type !== "moment.pin") return;
    const name = event.payload["pinnedName"];
    pins.set(momentId, {
      momentId,
      threadId: moment.threadId,
      name: truncate(typeof name === "string" && name.length > 0 ? name : moment.title, PINNED_NAME_MAX),
      pinnedAt: clock.now(),
    });
  };
}
