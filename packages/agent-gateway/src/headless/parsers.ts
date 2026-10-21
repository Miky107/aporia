import type { AgentEvent, StopReason, ToolKind } from "../ports";
import type { HeadlessFormat } from "../registry";
import { isRecord, readNumber, readString } from "../util";

/**
 * Turns one output line into UI events. Malformed, unknown or partial lines
 * yield nothing, so they can never end a turn by accident.
 */
export type LineParser = (line: string) => AgentEvent[];

type Json = Record<string, unknown>;

const CLAUDE_TOOL_KINDS: ReadonlyMap<string, ToolKind> = new Map<string, ToolKind>([
  ["Read", "read"],
  ["Grep", "search"],
  ["Glob", "search"],
  ["LS", "search"],
  ["Edit", "edit"],
  ["MultiEdit", "edit"],
  ["Write", "edit"],
  ["NotebookEdit", "edit"],
  ["Bash", "execute"],
  ["BashOutput", "execute"],
  ["KillShell", "execute"],
  ["WebFetch", "fetch"],
  ["WebSearch", "fetch"],
  ["ExitPlanMode", "switch_mode"],
]);

function parseJson(line: string): Json | undefined {
  try {
    const value: unknown = JSON.parse(line);
    return isRecord(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

function recordOf(value: unknown): Json | undefined {
  return isRecord(value) ? value : undefined;
}

function recordsIn(value: unknown): Json[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function textOf(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

// Claude Code stream-json ------------------------------------------------------

function claudeStopReason(raw: string | undefined): StopReason {
  if (raw === "max_tokens") return "max_tokens";
  if (raw === "refusal") return "refusal";
  return "end_turn";
}

function claudeToolUse(block: Json): AgentEvent[] {
  const id = readString(block, "id");
  const name = readString(block, "name");
  if (id === undefined || name === undefined) return [];
  // The title is the tool name only: tool inputs can carry file contents or secrets.
  const kind = CLAUDE_TOOL_KINDS.get(name) ?? "other";
  return [{ type: "tool_call", id, title: name, kind, status: "in_progress" }];
}

function claudeToolResult(block: Json): AgentEvent[] {
  const id = readString(block, "tool_use_id");
  if (id === undefined) return [];
  return [
    { type: "tool_call_update", id, status: block.is_error === true ? "failed" : "completed" },
  ];
}

function claudeBlock(block: Json): AgentEvent[] {
  switch (block.type) {
    case "text": {
      const text = textOf(block.text);
      return text === undefined ? [] : [{ type: "message_chunk", text }];
    }
    case "thinking": {
      const text = textOf(block.thinking);
      return text === undefined ? [] : [{ type: "thought_chunk", text }];
    }
    case "tool_use":
      return claudeToolUse(block);
    case "tool_result":
      return claudeToolResult(block);
    default:
      return [];
  }
}

function claudeBlocks(event: Json): Json[] {
  return recordsIn(recordOf(event.message)?.content);
}

function claudeResult(event: Json): AgentEvent {
  if (event.is_error === true) {
    return {
      type: "error",
      code: "agent_error",
      message: readString(event, "result") ?? "Agent reported an error",
    };
  }
  return { type: "done", stopReason: claudeStopReason(readString(event, "stop_reason")) };
}

/** Parses one `claude -p --output-format stream-json --verbose` line. */
export function parseClaudeLine(line: string): AgentEvent[] {
  const event = parseJson(line);
  if (event === undefined) return [];
  switch (event.type) {
    case "assistant":
    case "user":
      return claudeBlocks(event).flatMap(claudeBlock);
    case "result":
      return [claudeResult(event)];
    default:
      return [];
  }
}

// Codex exec --json ------------------------------------------------------------

type ItemPhase = "started" | "completed";

function codexFailure(event: Json): string {
  const error = recordOf(event.error);
  const message = error === undefined ? undefined : readString(error, "message");
  return message ?? "Agent turn failed";
}

function codexCommandDone(item: Json, id: string): AgentEvent[] {
  const exitCode = readNumber(item, "exit_code");
  const failed = item.status === "failed" || (exitCode !== undefined && exitCode !== 0);
  return [{ type: "tool_call_update", id, status: failed ? "failed" : "completed" }];
}

/** Item types other than agent messages and commands are ignored until their shape is verified. */
function codexItem(item: unknown, phase: ItemPhase): AgentEvent[] {
  const record = recordOf(item);
  if (record === undefined) return [];
  if (record.type === "agent_message") {
    const text = textOf(record.text);
    return phase === "completed" && text !== undefined ? [{ type: "message_chunk", text }] : [];
  }
  const id = readString(record, "id");
  if (record.type !== "command_execution" || id === undefined) return [];
  if (phase === "started") {
    return [
      { type: "tool_call", id, title: "Run command", kind: "execute", status: "in_progress" },
    ];
  }
  return codexCommandDone(record, id);
}

/** Parses one `codex exec --json` line. A bare `error` event is ignored: Codex may retry after it. */
export function parseCodexLine(line: string): AgentEvent[] {
  const event = parseJson(line);
  if (event === undefined) return [];
  switch (event.type) {
    case "item.started":
      return codexItem(event.item, "started");
    case "item.completed":
      return codexItem(event.item, "completed");
    case "turn.completed":
      return [{ type: "done", stopReason: "end_turn" }];
    case "turn.failed":
      return [{ type: "error", code: "agent_error", message: codexFailure(event) }];
    default:
      return [];
  }
}

const PARSERS: Readonly<Record<HeadlessFormat, LineParser>> = {
  "claude-stream-json": parseClaudeLine,
  "codex-jsonl": parseCodexLine,
};

export function parserFor(format: HeadlessFormat): LineParser {
  return PARSERS[format];
}
