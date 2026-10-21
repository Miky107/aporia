import type { SessionEvent } from "../session/contracts";
import { reduceThreadEvent } from "./reduceThreadEvent";
import type { ThreadData } from "./threadTypes";

/**
 * Mode ordering. A thread read (GET, or the reply to the person's own PATCH) and a live
 * thread.mode_changed can arrive in either order. `modeVersion` counts the live mode events applied
 * (and thread switches); a read is stamped with it when issued and applies only if it is unchanged
 * when the read resolves. Live mode events apply in session seq order: one at or below the last
 * applied mode seq is dropped.
 */
export interface ModeClock {
  readonly modeVersion: number;
  readonly lastModeSeq: number | null;
}

export const INITIAL_MODE_CLOCK: ModeClock = { modeVersion: 0, lastModeSeq: null };

/** Applies a live thread.mode_changed unless it is not newer than the last one applied. */
export function applyModeEvent(
  data: ThreadData,
  clock: ModeClock,
  event: Extract<SessionEvent, { readonly name: "thread.mode_changed" }>,
): ThreadData & Partial<ModeClock> {
  if (clock.lastModeSeq !== null && event.seq <= clock.lastModeSeq) {
    return data;
  }
  const next = reduceThreadEvent(data, event);
  if (next === data) {
    return data;
  }
  return { ...next, modeVersion: clock.modeVersion + 1, lastModeSeq: event.seq };
}

/** Whether a read stamped with `stamp` when issued is still newer than every live mode event applied. */
export function isCurrentRead(clock: ModeClock, stamp: number): boolean {
  return stamp === clock.modeVersion;
}
