import { truncate } from "../text.js";
import { PINNED_NAME_MAX, type MomentRef } from "./moment.js";

/** Projection row of a pin. Moments are append-only, so the name lives here and never on the moment. */
export interface MomentPin {
  readonly momentId: string;
  readonly threadId: string;
  readonly name: string;
  readonly pinnedAt: Date;
}

/** Builds the pin for a moment. A blank or missing name falls back to the moment title. */
export function pinMoment(moment: MomentRef, name: string | undefined, now: Date): MomentPin {
  const label = name?.trim() ?? "";
  return {
    momentId: moment.id,
    threadId: moment.threadId,
    name: truncate(label.length > 0 ? label : moment.title, PINNED_NAME_MAX),
    pinnedAt: now,
  };
}

/** Read-side join: overlays active pins on immutable moments. */
export function withPinnedNames(moments: readonly MomentRef[], pins: readonly MomentPin[]): readonly MomentRef[] {
  const names = new Map(pins.map((pin) => [pin.momentId, pin.name]));
  return moments.map((moment) => ({ ...moment, pinnedName: names.get(moment.id) ?? null }));
}
