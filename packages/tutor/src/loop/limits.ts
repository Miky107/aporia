import { TURN_LIMITS } from "@aporia/core/generated";
import { scaleTimeout } from "@aporia/model-runtime";
import type { TurnLimits } from "./deps.js";

/**
 * The generated turn limits with the two wall-clock deadlines stretched by a profile's latency scale. The UI holds
 * (thinking indicator, figure marker) and the call budget are not latency, so they stay as authored.
 */
export function scaledTurnLimits(timeoutScale: number): Partial<TurnLimits> {
  return {
    deadlineMs: scaleTimeout(TURN_LIMITS.deadlineMs, timeoutScale),
    hardAbortMs: scaleTimeout(TURN_LIMITS.hardAbortMs, timeoutScale),
  };
}
