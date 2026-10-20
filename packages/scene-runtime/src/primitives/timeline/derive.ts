import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { eventsOf, gapsOf } from "./events.js";

/** O(n log n) `gap`: time from the previous event, one entry per event in props order. */
export function deriveTimeline(props: Props, ctx: RenderCtx): Derived {
  const { events, isDate } = eventsOf(props, ctx);
  return { gap: gapsOf(events, isDate) };
}
