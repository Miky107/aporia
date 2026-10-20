import type { Detection, OpenHold } from "./types.js";

// R-10 section 3.6: below this confidence the claim is noise, not a held error.
export const DETECTION_THRESHOLD = 0.6;

// Opens a hold when confident enough and none is open for the same misconception. A relapse after a
// repair arrives here with no open hold, so it opens a new one (the relapse is data). O(|open|).
export function shouldOpenHold(detection: Detection, open: readonly OpenHold[]): boolean {
  return (
    detection.confidence >= DETECTION_THRESHOLD &&
    !open.some((hold) => hold.misconceptionId === detection.misconceptionId)
  );
}

export function clampConfidence(value: number): number {
  return Math.min(1, Math.max(0, value));
}
