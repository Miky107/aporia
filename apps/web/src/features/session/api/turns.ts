import { utteranceRequestSchema } from "../contracts";
import type { UtteranceRequest } from "../contracts";
import { sendRequest } from "./http";
import type { FetchLike } from "./http";

/**
 * POST /sessions/{sessionId}/turns. Idempotent on clientSeq: a 409 means the turn
 * was already processed, so it counts as success (ADR-028 §5).
 */
export async function postTurn(
  sessionId: string,
  utterance: UtteranceRequest,
  fetchImpl?: FetchLike,
): Promise<void> {
  await sendRequest(
    {
      method: "POST",
      path: `/sessions/${encodeURIComponent(sessionId)}/turns`,
      body: utteranceRequestSchema.parse(utterance),
      okStatuses: [202, 409],
    },
    fetchImpl,
  );
}
