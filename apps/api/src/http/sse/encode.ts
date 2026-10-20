import type { SessionEvent } from "@aporia/core/generated";

const SCHEMA_VERSION = "1";

/**
 * Comment frame written the moment the stream opens. Node only flushes response headers with the first body bytes,
 * so without it a proxy (the web dev server) and the browser's EventSource would not see the stream as open until
 * the first event or heartbeat. Comments are invisible to EventSource and never move Last-Event-ID.
 */
export function encodeOpenFrame(): string {
  return ": open\n\n";
}

/**
 * One tutor event as an SSE frame. The tutor and the event log already stamped `seq`, `turnId`, `ts` and
 * `schemaVersion` into `data`: the frame forwards them untouched, with `seq` as the SSE `id` for resume.
 */
export function encodeEventFrame(event: SessionEvent): string {
  return `id: ${String(event.data.seq)}\nevent: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`;
}

/**
 * `system.tick` heartbeat. It carries the last delivered `seq` but no `id:` line, so it never moves the client's
 * Last-Event-ID, and it is never persisted.
 */
export function encodeTickFrame(lastSeq: number, now: Date): string {
  const iso = now.toISOString();
  const data = { now: iso, schemaVersion: SCHEMA_VERSION, seq: Math.max(0, lastSeq), ts: iso, turnId: "" };
  return `event: system.tick\ndata: ${JSON.stringify(data)}\n\n`;
}

/** Last-Event-ID to keyset cursor: a missing or malformed header replays from the first event. */
export function parseLastEventId(raw: string | undefined): number {
  const trimmed = raw?.trim() ?? "";
  return /^\d+$/u.test(trimmed) ? Number(trimmed) : -1;
}
