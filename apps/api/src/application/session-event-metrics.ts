import { SESSION_EVENT_NAMES } from "@aporia/core/generated";
import type { SessionEventStore } from "../ports/session-events.js";
import type { AporiaMetrics } from "../ports/metrics.js";
import {
  MOMENT_FOCUS_EVENT,
  MOMENT_PIN_EVENT,
  USER_UTTERANCE_EVENT,
} from "../domain/events/catalog.js";

/** Label of every event type outside the catalog, so an unexpected type cannot grow the label set. */
export const OTHER_EVENT_TYPE = "other";

/** The event types the api persists: every streamed name of the contract plus the internal ones. */
export const EVENT_CATALOG: ReadonlySet<string> = new Set<string>([
  ...SESSION_EVENT_NAMES,
  USER_UTTERANCE_EVENT,
  MOMENT_FOCUS_EVENT,
  MOMENT_PIN_EVENT,
  "assessment.recorded",
]);

export function eventTypeLabel(type: string): string {
  return EVENT_CATALOG.has(type) ? type : OTHER_EVENT_TYPE;
}

/**
 * Counts every event that reaches the log: `append` (streamed, stamped by the store) and `record` (internal).
 * A count happens only after the inner call resolved, so a failed write is never counted. Behaviour is otherwise
 * identical: results and errors pass through untouched.
 */
export function withSessionEventMetrics(
  store: SessionEventStore,
  metrics: Pick<AporiaMetrics, "sessionEvents">,
): SessionEventStore {
  const count = (type: string): void => {
    metrics.sessionEvents.inc({ type: eventTypeLabel(type) });
  };
  return {
    ...store,
    append: async (sessionId, draft) => {
      const event = await store.append(sessionId, draft);
      count(draft.event);
      return event;
    },
    record: async (event) => {
      await store.record(event);
      count(event.type);
    },
  };
}
