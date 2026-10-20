import { daysBetween } from "../mastery/retention.js";
import type { OpenHold, RepairObservation } from "./types.js";

// R-10 section 3.6: reconstruct = two consistent evidences on distinct representations.
export const REPAIR_REPRESENTATIONS = 2;
export const VERIFICATION_DAYS = 7;

export interface RepairStep {
  readonly representations: readonly string[];
  readonly repaired: boolean;
}

// Folds one observation into a hold. Only consistent evidence on the hold's concept counts; set semantics make
// repeating the same representation a no-op, which also makes replaying an event idempotent.
export function advanceRepair(hold: OpenHold, observation: RepairObservation): RepairStep {
  const counts = observation.consistent && observation.conceptId === hold.conceptId;
  const representations = counts && !hold.representations.includes(observation.representation)
    ? [...hold.representations, observation.representation]
    : hold.representations;
  return { representations, repaired: representations.length >= REPAIR_REPRESENTATIONS };
}

// A repaired hold is re-checked once, a week after it closed.
export function verificationDue(closedAt: Date, now: Date): boolean {
  return daysBetween(closedAt, now) >= VERIFICATION_DAYS;
}
