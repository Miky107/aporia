import { invalidExpectation } from "../checks";
import type { GradeContext, GradeResult } from "../types";
import { eventNamesOf, NO_STREAM } from "./event-names";
import { parseEventsSpec } from "./spec";

export const EVENT_MISSING_RULE = "event.missing";

/** Passes iff every event named in `expect.events.emitted` was emitted by the turn. */
export function gradeEventEmitted(expected: unknown, actual: unknown, context?: GradeContext): GradeResult {
  const spec = parseEventsSpec(expected);
  if (spec === undefined || spec.emitted.length === 0) return invalidExpectation("event-emitted", "events.emitted: a list of event names");
  const names = eventNamesOf(actual, context);
  if (names === undefined) return { pass: false, score: 0, details: NO_STREAM, ruleIds: [EVENT_MISSING_RULE] };
  const missing = spec.emitted.filter((name) => !names.includes(name));
  if (missing.length === 0) return { pass: true, score: 1, details: `emitted: ${spec.emitted.join(", ")}` };
  return {
    pass: false,
    score: (spec.emitted.length - missing.length) / spec.emitted.length,
    details: `not emitted: ${missing.join(", ")} (saw: ${names.join(", ") || "nothing"})`,
    ruleIds: [EVENT_MISSING_RULE],
  };
}
