import { z } from "zod";

const Names = z.array(z.string().min(1));

/** What the event graders read from `expect`: `events: { emitted, absent }` and/or a top-level `absent: [names]`. */
const EventsSpecSchema = z.object({
  events: z.object({ emitted: Names.optional(), absent: Names.optional() }).optional(),
  absent: Names.optional(),
});

export interface EventsSpec {
  readonly emitted: readonly string[];
  readonly absent: readonly string[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** `expect.events` as an object that lists `emitted` names. Owned by `event-emitted`. */
export const isEmittedEntry = (key: string, value: unknown): boolean => key === "events" && isRecord(value) && "emitted" in value;

/**
 * Ownership rule for the two keys that may mean "absent":
 *  - `absent: { path: { absent: true } }` is about output fields and belongs to the `absent` grader;
 *  - `absent: [event names]` and `events.absent: [event names]` are about the event stream and belong to `event-absent`.
 * The value shape decides, so listing both graders in one case never leaves a key ungraded or graded twice.
 */
export const isAbsentEntry = (key: string, value: unknown): boolean =>
  (key === "events" && isRecord(value) && "absent" in value) || (key === "absent" && Array.isArray(value));

/** Parses the expectation handed to an event grader; undefined when it has the wrong shape. */
export function parseEventsSpec(expected: unknown): EventsSpec | undefined {
  const parsed = EventsSpecSchema.safeParse(expected);
  if (!parsed.success) return undefined;
  const { events, absent } = parsed.data;
  return { emitted: events?.emitted ?? [], absent: [...(events?.absent ?? []), ...(absent ?? [])] };
}
