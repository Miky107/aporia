import { color, SURFACE } from "../shared/tones.js";
import type { EventState } from "./events.js";

/** How one event is painted: its line, the fill of its marker or span, and the dash of both. */
export interface EventStyle {
  readonly stroke: string;
  readonly fill: string;
  readonly dash: string | undefined;
}

/**
 * O(1) The look of an event from its state, so the state reads without colour too: done is solid and filled, pending
 * dashed and hollow, missed solid in tension; the selected event is accented whatever its state.
 */
export function styleOf(state: EventState, selected: boolean): EventStyle {
  if (selected) return { stroke: color("accent"), fill: color("accent"), dash: undefined };
  switch (state) {
    case "done":
      return { stroke: color("ink"), fill: color("ink"), dash: undefined };
    case "pending":
      return { stroke: color("muted"), fill: SURFACE, dash: "4 3" };
    case "missed":
      return { stroke: color("tension"), fill: color("tension"), dash: undefined };
    default:
      return { stroke: color("ink"), fill: SURFACE, dash: undefined };
  }
}
