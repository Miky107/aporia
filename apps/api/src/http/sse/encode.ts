import { SCHEMA_VERSION, type SessionEvent } from "../../domain/events/event.js";

/** SSE comment frame. Clients ignore it; it keeps idle connections alive through proxies. */
export const HEARTBEAT_FRAME = ": heartbeat\n\n";

/** Renders one event as an SSE frame. The envelope wins over any body member with the same name. */
export function encodeSseFrame(event: SessionEvent): string {
  const data = {
    ...event.body,
    schemaVersion: SCHEMA_VERSION,
    seq: event.seq,
    turnId: event.turnId,
    ts: event.ts.toISOString(),
  };
  return `id: ${String(event.seq)}\nevent: ${event.type}\ndata: ${JSON.stringify(data)}\n\n`;
}
