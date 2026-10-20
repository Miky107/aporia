import { invalidExpectation } from "../checks";
import type { GradeContext, GradeResult } from "../types";
import { eventNamesOf, NO_STREAM } from "./event-names";
import { parseEventsSpec } from "./spec";

export const EVENT_FORBIDDEN_RULE = "event.forbidden";

/** Passes iff none of the events named in `expect.events.absent` (or a top-level `expect.absent` list) was emitted. */
export function gradeEventAbsent(expected: unknown, actual: unknown, context?: GradeContext): GradeResult {
  const spec = parseEventsSpec(expected);
  if (spec === undefined || spec.absent.length === 0) return invalidExpectation("event-absent", "events.absent (or absent): a list of event names");
  const names = eventNamesOf(actual, context);
  if (names === undefined) return { pass: false, score: 0, details: NO_STREAM, ruleIds: [EVENT_FORBIDDEN_RULE] };
  const present = spec.absent.filter((name) => names.includes(name));
  if (present.length === 0) return { pass: true, score: 1, details: `absent: ${spec.absent.join(", ")}` };
  return {
    pass: false,
    score: (spec.absent.length - present.length) / spec.absent.length,
    details: `forbidden event emitted: ${present.join(", ")}`,
    ruleIds: [EVENT_FORBIDDEN_RULE],
  };
}
