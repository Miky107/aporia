import { sendRequest } from "./http";
import type { FetchLike } from "./http";

const momentPath = (sessionId: string, momentId: string, action: "focus" | "pin"): string =>
  `/sessions/${encodeURIComponent(sessionId)}/moments/${encodeURIComponent(momentId)}/${action}`;

/** POST /sessions/{sessionId}/moments/{momentId}/focus: records the focus; no decision is generated. */
export async function postFocus(
  sessionId: string,
  momentId: string,
  fetchImpl?: FetchLike,
): Promise<void> {
  await sendRequest(
    { method: "POST", path: momentPath(sessionId, momentId, "focus"), okStatuses: [204] },
    fetchImpl,
  );
}

/** POST /sessions/{sessionId}/moments/{momentId}/pin with an optional name (max 60 chars). */
export async function postPin(
  sessionId: string,
  momentId: string,
  name?: string,
  fetchImpl?: FetchLike,
): Promise<void> {
  await sendRequest(
    {
      method: "POST",
      path: momentPath(sessionId, momentId, "pin"),
      body: name === undefined ? {} : { name },
      okStatuses: [204],
    },
    fetchImpl,
  );
}
