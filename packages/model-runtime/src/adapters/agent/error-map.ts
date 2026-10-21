import { type ErrorKind, type RuntimeError, runtimeError } from "../../domain/errors.js";
import type { ProviderEvent } from "../../domain/events.js";

/**
 * Backend error codes to runtime kinds. A missing agent or failed launch is `invalid_request` (non-retryable, so the
 * loop moves to the next candidate); a lost process or session is `network` (retryable on a fresh session).
 */
const KIND_BY_CODE: Readonly<Partial<Record<string, ErrorKind>>> = {
  unknown_agent: "invalid_request",
  not_available: "invalid_request",
  spawn_failed: "invalid_request",
  invalid_request: "invalid_request",
  unknown_session: "network",
  process_exited: "network",
  busy: "overloaded",
  timeout: "timeout",
  protocol_error: "server",
  agent_error: "server",
};

export function agentRuntimeError(code: string, message: string): RuntimeError {
  return runtimeError(KIND_BY_CODE[code] ?? "server", message);
}

export type FinishReason = Extract<ProviderEvent, { type: "finish" }>["reason"];

/** ACP stop reasons to provider finish reasons. Unknown reasons count as a normal end; the output check decides. */
export function finishReasonOf(stopReason: string): FinishReason {
  switch (stopReason) {
    case "max_tokens":
    case "max_turn_requests":
      return "length";
    case "refusal":
      return "refusal";
    case "cancelled":
      return "aborted";
    default:
      return "stop";
  }
}
