import type {
  ContentBlock,
  Plan,
  PlanEntry,
  SessionUpdate,
  ToolCall,
  ToolCallStatus,
  ToolCallUpdate,
  ToolKind as AcpToolKind,
} from "@agentclientprotocol/sdk";
import type { AgentEvent, PlanItem, ToolKind, ToolStatus } from "../ports";

const TOOL_KINDS: readonly ToolKind[] = [
  "read",
  "edit",
  "delete",
  "move",
  "search",
  "execute",
  "think",
  "fetch",
  "switch_mode",
  "other",
];

const TOOL_STATUSES: readonly ToolStatus[] = ["pending", "in_progress", "completed", "failed"];

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (values as readonly string[]).includes(value);
}

/** Unknown or missing kinds become "other", which default-denies. */
export function mapToolKind(kind: AcpToolKind | null | undefined): ToolKind {
  return isOneOf(TOOL_KINDS, kind) ? kind : "other";
}

export function mapToolStatus(status: ToolCallStatus | null | undefined): ToolStatus | undefined {
  return isOneOf(TOOL_STATUSES, status) ? status : undefined;
}

function toPlanItem(entry: PlanEntry): PlanItem {
  return { content: entry.content, priority: entry.priority, status: entry.status };
}

function toolCallEvent(call: ToolCall): AgentEvent {
  return {
    type: "tool_call",
    id: call.toolCallId,
    title: call.title,
    kind: mapToolKind(call.kind),
    status: mapToolStatus(call.status) ?? "pending",
  };
}

function toolUpdateEvent(update: ToolCallUpdate): AgentEvent {
  const event: { type: "tool_call_update"; id: string; title?: string; status?: ToolStatus } = {
    type: "tool_call_update",
    id: update.toolCallId,
  };
  if (update.title) event.title = update.title;
  const status = mapToolStatus(update.status);
  if (status !== undefined) event.status = status;
  return event;
}

function planEvent(plan: Plan): AgentEvent {
  return { type: "plan", entries: plan.entries.map(toPlanItem) };
}

/** Only text content is rendered. Images, resources and empty chunks are ignored. */
function textOf(content: ContentBlock): string | undefined {
  return content.type === "text" && content.text !== "" ? content.text : undefined;
}

function messageEvent(content: ContentBlock): AgentEvent | undefined {
  const text = textOf(content);
  return text === undefined ? undefined : { type: "message_chunk", text };
}

function thoughtEvent(content: ContentBlock): AgentEvent | undefined {
  const text = textOf(content);
  return text === undefined ? undefined : { type: "thought_chunk", text };
}

/**
 * Maps one ACP session/update payload to a UI event. Returns undefined for
 * updates the UI does not render (user echoes, usage, commands, modes).
 */
export function mapSessionUpdate(update: SessionUpdate): AgentEvent | undefined {
  switch (update.sessionUpdate) {
    case "agent_message_chunk":
      return messageEvent(update.content);
    case "agent_thought_chunk":
      return thoughtEvent(update.content);
    case "tool_call":
      return toolCallEvent(update);
    case "tool_call_update":
      return toolUpdateEvent(update);
    case "plan":
      return planEvent(update);
    default:
      return undefined;
  }
}
