/**
 * What the agent adapter needs from an agent backend. This is a port: model-runtime never imports the agent gateway.
 * The composition root adapts the gateway to this shape (apps/api/src/composition/agent-backend.ts).
 */

/** Events of one agent turn. Thought, tool and plan updates arrive as `activity` and carry no visible text. */
export type AgentBackendEvent =
  | { readonly type: "message"; readonly text: string }
  | { readonly type: "activity"; readonly chars: number }
  | { readonly type: "done"; readonly stopReason: string }
  | { readonly type: "error"; readonly code: string; readonly message: string };

export interface AgentBackend {
  /** Opens a session for one thread. Rejects with `AgentBackendError` when the agent cannot run. */
  startSession(input: { readonly agentId: string; readonly threadId: string }): Promise<string>;
  /** Runs one turn. Every turn ends with `done` or `error`; an aborted signal ends it with `done` (cancelled). */
  prompt(sessionId: string, text: string, signal: AbortSignal): AsyncIterable<AgentBackendEvent>;
  cancel(sessionId: string): Promise<void>;
  close(sessionId: string): Promise<void>;
}

/** Rejection of a backend call. `code` uses the same vocabulary as the `error` event. */
export class AgentBackendError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "AgentBackendError";
    this.code = code;
  }
}
