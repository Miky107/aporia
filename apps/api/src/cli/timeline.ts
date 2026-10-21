/** The event that closes one tutor turn. Streamed once per turn, so counting it counts turns. */
export const TURN_BOUNDARY_EVENT = "turn.completed";

/** Fields the store adds to every streamed event. They are the envelope, not the payload. */
const ENVELOPE_KEYS: ReadonlySet<string> = new Set(["schemaVersion", "seq", "ts"]);

export interface TimelineEvent {
  readonly event: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/** Sequence number of a streamed event; `undefined` when the store did not stamp one. */
export function seqOf(event: TimelineEvent): number | undefined {
  const seq = event.data.seq;
  return typeof seq === "number" && Number.isSafeInteger(seq) ? seq : undefined;
}

/**
 * One line per event: seq, timestamp, type and the payload field names. Values are left out on purpose: the
 * timeline shows the shape of a session, and utterances and model text stay out of the terminal.
 */
export function formatEventLine(event: TimelineEvent): string {
  const seq = seqOf(event);
  const ts = typeof event.data.ts === "string" ? event.data.ts : "-";
  const fields = Object.keys(event.data).filter((key) => !ENVELOPE_KEYS.has(key));
  return `${String(seq ?? "-").padStart(5)}  ${ts}  ${event.event}  [${fields.join(", ")}]`;
}

export function formatTimeline(events: readonly TimelineEvent[]): readonly string[] {
  return events.map(formatEventLine);
}

export function countTurns(events: readonly TimelineEvent[]): number {
  return events.filter((event) => event.event === TURN_BOUNDARY_EVENT).length;
}

/**
 * The events up to and including the `turns`-th turn boundary. `undefined` when the session has fewer completed
 * turns than asked for, so the caller can say so instead of printing a partial turn as if it were the whole.
 */
export function takeThroughTurn<T extends TimelineEvent>(
  events: readonly T[],
  turns: number,
): readonly T[] | undefined {
  let seen = 0;
  for (const [index, event] of events.entries()) {
    if (event.event !== TURN_BOUNDARY_EVENT) continue;
    seen += 1;
    if (seen === turns) return events.slice(0, index + 1);
  }
  return undefined;
}
