import { createSessionResponseSchema } from "../contracts";
import type { CreateSessionResponse } from "../contracts";
import { requestJson } from "./http";
import type { FetchLike } from "./http";

/** POST /threads/{threadId}/sessions: returns the sessionId and the SSE streamUrl. */
export function createSession(
  threadId: string,
  fetchImpl?: FetchLike,
): Promise<CreateSessionResponse> {
  return requestJson(
    {
      method: "POST",
      path: `/threads/${encodeURIComponent(threadId)}/sessions`,
      okStatuses: [201],
    },
    createSessionResponseSchema,
    fetchImpl,
  );
}
