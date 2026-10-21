import { envelopeSchemaFor, sessionEventPayloadSchemas } from "../contracts";
import type { SessionEvent, SessionEventName } from "../contracts";

export function isSessionEventName(name: string): name is SessionEventName {
  return Object.hasOwn(sessionEventPayloadSchemas, name);
}

export const SESSION_EVENT_NAMES: readonly SessionEventName[] = Object.keys(
  sessionEventPayloadSchemas,
).filter(isSessionEventName);

function parseJsonObject(data: unknown): unknown {
  if (typeof data !== "string") {
    return undefined;
  }
  try {
    return JSON.parse(data) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Turns one SSE message (event name + JSON data) into a typed event.
 * Returns undefined for unknown names or payloads that fail validation.
 */
export function parseSessionMessage(name: string, data: unknown): SessionEvent | undefined {
  if (!isSessionEventName(name)) {
    return undefined;
  }
  const raw = parseJsonObject(data);
  const envelope = envelopeSchemaFor(name).safeParse(raw);
  const payload = sessionEventPayloadSchemas[name].safeParse(raw);
  if (!envelope.success || !payload.success) {
    return undefined;
  }
  // The schema lookup is keyed by `name`, so the payload matches the event name.
  return {
    name,
    seq: envelope.data.seq,
    ...(envelope.data.turnId === undefined ? {} : { turnId: envelope.data.turnId }),
    ts: envelope.data.ts,
    payload: payload.data,
  } as SessionEvent;
}
