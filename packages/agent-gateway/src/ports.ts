/**
 * Public, UI-agnostic contract for driving the user's own coding agents.
 * Nothing in this file mentions ACP, JSON-RPC or a specific CLI.
 */

export const AGENT_IDS = ["claude-code", "codex", "gemini", "copilot"] as const;
export type AgentId = (typeof AGENT_IDS)[number];

export type Transport = "acp" | "headless";

export type ToolKind =
  | "read"
  | "edit"
  | "delete"
  | "move"
  | "search"
  | "execute"
  | "think"
  | "fetch"
  | "switch_mode"
  | "other";

export type ToolStatus = "pending" | "in_progress" | "completed" | "failed";

export type PlanPriority = "high" | "medium" | "low";
export type PlanStatus = "pending" | "in_progress" | "completed";

export interface PlanItem {
  readonly content: string;
  readonly priority: PlanPriority;
  readonly status: PlanStatus;
}

export type StopReason = "end_turn" | "max_tokens" | "max_turn_requests" | "refusal" | "cancelled";

export type PermissionDecision = "allow" | "deny";

export type GatewayErrorCode =
  | "unknown_agent"
  | "not_available"
  | "invalid_request"
  | "unknown_session"
  | "busy"
  | "spawn_failed"
  | "protocol_error"
  | "agent_error"
  | "process_exited"
  | "timeout";

/** Normalized stream item emitted while a prompt runs. Every prompt ends with `done` or `error`. */
export type AgentEvent =
  | { readonly type: "message_chunk"; readonly text: string }
  | { readonly type: "thought_chunk"; readonly text: string }
  | {
      readonly type: "tool_call";
      readonly id: string;
      readonly title: string;
      readonly kind: ToolKind;
      readonly status: ToolStatus;
    }
  | {
      readonly type: "tool_call_update";
      readonly id: string;
      readonly title?: string;
      readonly status?: ToolStatus;
    }
  | { readonly type: "plan"; readonly entries: readonly PlanItem[] }
  | {
      readonly type: "permission_request";
      readonly toolCallId: string;
      readonly title: string;
      readonly kind: ToolKind;
      readonly decision: PermissionDecision;
      readonly optionId?: string;
    }
  | { readonly type: "done"; readonly stopReason: StopReason }
  | { readonly type: "error"; readonly code: GatewayErrorCode; readonly message: string };

/** Folders the agent may read. Writes and terminals are never granted. */
export interface Grants {
  readonly readFolders: readonly string[];
}

export interface AgentAvailability {
  readonly agentId: AgentId;
  readonly label: string;
  readonly available: boolean;
  readonly transport?: Transport;
  readonly command?: string;
  readonly version?: string;
  readonly installHint?: string;
  readonly reason?: string;
}

export interface StartSessionInput {
  readonly agentId: AgentId;
  readonly cwd: string;
  readonly grants: Grants;
}

export interface StartedSession {
  readonly sessionId: string;
  readonly agentId: AgentId;
  readonly transport: Transport;
}

export interface PromptOptions {
  readonly signal?: AbortSignal;
}

export interface AgentGateway {
  detect(): Promise<AgentAvailability[]>;
  startSession(input: StartSessionInput): Promise<StartedSession>;
  prompt(sessionId: string, text: string, options?: PromptOptions): AsyncIterable<AgentEvent>;
  cancel(sessionId: string): Promise<void>;
  close(sessionId: string): Promise<void>;
  shutdown(): Promise<void>;
}
