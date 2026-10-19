import { truncate } from "../text.js";
import { PINNED_NAME_MAX, type Moment } from "./moment.js";

/** Pins a moment. A blank or missing name falls back to the moment title. */
export function pinMoment(moment: Moment, name: string | undefined): Moment {
  const label = name?.trim() ?? "";
  const pinnedName = truncate(label.length > 0 ? label : moment.title, PINNED_NAME_MAX);
  return { ...moment, pinnedName };
}
