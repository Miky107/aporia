import { describe, expect, it } from "vitest";
import { parseClaudeLine, parseCodexLine, parserFor } from "./parsers";

const json = (value: unknown): string => JSON.stringify(value);

describe("parseClaudeLine content", () => {
  it("maps assistant text and thinking blocks", () => {
    const line = json({
      type: "assistant",
      message: {
        content: [
          { type: "thinking", thinking: "plan" },
          { type: "text", text: "Hello" },
        ],
      },
    });
    expect(parseClaudeLine(line)).toEqual([
      { type: "thought_chunk", text: "plan" },
      { type: "message_chunk", text: "Hello" },
    ]);
  });

  it("ignores empty text, unknown block types and non-array content", () => {
    const line = json({
      type: "assistant",
      message: {
        content: [
          { type: "text", text: "" },
          { type: "thinking" },
          { type: "image", source: {} },
          "not a block",
        ],
      },
    });
    expect(parseClaudeLine(line)).toEqual([]);
    expect(parseClaudeLine(json({ type: "assistant", message: { content: "text" } }))).toEqual([]);
    expect(parseClaudeLine(json({ type: "assistant" }))).toEqual([]);
  });
});

describe("parseClaudeLine tool calls", () => {
  it("maps tool_use to a tool call titled by tool name only, with a kind from the tool name", () => {
    const read = json({
      type: "assistant",
      message: {
        content: [
          { type: "tool_use", id: "u1", name: "Read", input: { file_path: "/secret/path" } },
        ],
      },
    });
    const shell = json({
      type: "assistant",
      message: {
        content: [{ type: "tool_use", id: "u2", name: "Bash", input: { command: "rm -rf x" } }],
      },
    });
    const unknown = json({
      type: "assistant",
      message: { content: [{ type: "tool_use", id: "u3", name: "Mystery", input: {} }] },
    });
    expect(parseClaudeLine(read)).toEqual([
      { type: "tool_call", id: "u1", title: "Read", kind: "read", status: "in_progress" },
    ]);
    expect(parseClaudeLine(shell)).toEqual([
      { type: "tool_call", id: "u2", title: "Bash", kind: "execute", status: "in_progress" },
    ]);
    expect(parseClaudeLine(unknown)).toEqual([
      { type: "tool_call", id: "u3", title: "Mystery", kind: "other", status: "in_progress" },
    ]);
  });

  it("maps every known Claude tool name to its kind", () => {
    const kinds: Record<string, string> = {
      Grep: "search",
      Glob: "search",
      LS: "search",
      Edit: "edit",
      MultiEdit: "edit",
      Write: "edit",
      NotebookEdit: "edit",
      BashOutput: "execute",
      KillShell: "execute",
      WebFetch: "fetch",
      WebSearch: "fetch",
      ExitPlanMode: "switch_mode",
    };
    for (const [name, kind] of Object.entries(kinds)) {
      const line = json({
        type: "assistant",
        message: { content: [{ type: "tool_use", id: "x", name, input: {} }] },
      });
      expect(parseClaudeLine(line)).toEqual([
        { type: "tool_call", id: "x", title: name, kind, status: "in_progress" },
      ]);
    }
  });
});

describe("parseClaudeLine tool calls — malformed blocks", () => {
  it("drops tool_use blocks without an id or name", () => {
    const line = json({
      type: "assistant",
      message: { content: [{ type: "tool_use", name: "Read" }] },
    });
    expect(parseClaudeLine(line)).toEqual([]);
  });
});

describe("parseClaudeLine tool results", () => {
  it("maps tool_result to completed or failed by is_error", () => {
    const ok = json({
      type: "user",
      message: { content: [{ type: "tool_result", tool_use_id: "u1", content: "ok" }] },
    });
    const bad = json({
      type: "user",
      message: {
        content: [{ type: "tool_result", tool_use_id: "u2", is_error: true, content: "no" }],
      },
    });
    expect(parseClaudeLine(ok)).toEqual([
      { type: "tool_call_update", id: "u1", status: "completed" },
    ]);
    expect(parseClaudeLine(bad)).toEqual([
      { type: "tool_call_update", id: "u2", status: "failed" },
    ]);
  });

  it("drops tool_result blocks without a tool_use_id", () => {
    const line = json({
      type: "user",
      message: { content: [{ type: "tool_result", content: "x" }] },
    });
    expect(parseClaudeLine(line)).toEqual([]);
  });
});

describe("parseClaudeLine results and noise", () => {
  it("maps a successful result to done with the stop reason", () => {
    expect(
      parseClaudeLine(json({ type: "result", is_error: false, stop_reason: "end_turn" })),
    ).toEqual([{ type: "done", stopReason: "end_turn" }]);
    expect(parseClaudeLine(json({ type: "result", stop_reason: "max_tokens" }))).toEqual([
      { type: "done", stopReason: "max_tokens" },
    ]);
    expect(parseClaudeLine(json({ type: "result", stop_reason: "refusal" }))).toEqual([
      { type: "done", stopReason: "refusal" },
    ]);
    expect(parseClaudeLine(json({ type: "result", stop_reason: "something-new" }))).toEqual([
      { type: "done", stopReason: "end_turn" },
    ]);
  });

  it("maps an error result to agent_error using its message", () => {
    expect(
      parseClaudeLine(json({ type: "result", is_error: true, result: "Out of credit" })),
    ).toEqual([{ type: "error", code: "agent_error", message: "Out of credit" }]);
    expect(parseClaudeLine(json({ type: "result", is_error: true }))).toEqual([
      { type: "error", code: "agent_error", message: "Agent reported an error" },
    ]);
  });

  it("skips malformed JSON, non-object JSON and unknown event types", () => {
    expect(parseClaudeLine("not json at all")).toEqual([]);
    expect(parseClaudeLine("[1,2,3]")).toEqual([]);
    expect(parseClaudeLine("42")).toEqual([]);
    expect(parseClaudeLine(json({ type: "system", subtype: "init" }))).toEqual([]);
  });
});

describe("parseCodexLine commands", () => {
  it("maps a command start and completion to a tool call and its update", () => {
    const started = json({
      type: "item.started",
      item: { id: "item_0", type: "command_execution", command: "ls", status: "in_progress" },
    });
    const completed = json({
      type: "item.completed",
      item: { id: "item_0", type: "command_execution", exit_code: 0, status: "completed" },
    });
    expect(parseCodexLine(started)).toEqual([
      {
        type: "tool_call",
        id: "item_0",
        title: "Run command",
        kind: "execute",
        status: "in_progress",
      },
    ]);
    expect(parseCodexLine(completed)).toEqual([
      { type: "tool_call_update", id: "item_0", status: "completed" },
    ]);
  });

  it("treats a completed command without an exit code as completed", () => {
    const line = json({ type: "item.completed", item: { id: "c", type: "command_execution" } });
    expect(parseCodexLine(line)).toEqual([
      { type: "tool_call_update", id: "c", status: "completed" },
    ]);
  });
});

describe("parseCodexLine items", () => {
  it("marks a command failed on failed status or a non-zero exit code", () => {
    const failedStatus = json({
      type: "item.completed",
      item: { id: "a", type: "command_execution", status: "failed" },
    });
    const nonZero = json({
      type: "item.completed",
      item: { id: "b", type: "command_execution", exit_code: 1, status: "completed" },
    });
    expect(parseCodexLine(failedStatus)).toEqual([
      { type: "tool_call_update", id: "a", status: "failed" },
    ]);
    expect(parseCodexLine(nonZero)).toEqual([
      { type: "tool_call_update", id: "b", status: "failed" },
    ]);
  });

  it("emits agent messages only when they complete with text", () => {
    const completed = json({
      type: "item.completed",
      item: { id: "m", type: "agent_message", text: "Done" },
    });
    const started = json({
      type: "item.started",
      item: { id: "m", type: "agent_message", text: "Partial" },
    });
    const empty = json({
      type: "item.completed",
      item: { id: "m", type: "agent_message", text: "" },
    });
    expect(parseCodexLine(completed)).toEqual([{ type: "message_chunk", text: "Done" }]);
    expect(parseCodexLine(started)).toEqual([]);
    expect(parseCodexLine(empty)).toEqual([]);
  });

  it("ignores item types it does not understand, and items without ids or records", () => {
    const reasoning = json({
      type: "item.completed",
      item: { id: "r", type: "reasoning", text: "x" },
    });
    const noId = json({ type: "item.started", item: { type: "command_execution" } });
    const scalar = json({ type: "item.started", item: 5 });
    expect(parseCodexLine(reasoning)).toEqual([]);
    expect(parseCodexLine(noId)).toEqual([]);
    expect(parseCodexLine(scalar)).toEqual([]);
  });
});

describe("parseCodexLine turns and noise", () => {
  it("maps turn.completed to done and turn.failed to agent_error", () => {
    expect(parseCodexLine(json({ type: "turn.completed", usage: {} }))).toEqual([
      { type: "done", stopReason: "end_turn" },
    ]);
    expect(
      parseCodexLine(json({ type: "turn.failed", error: { message: "Rate limited" } })),
    ).toEqual([{ type: "error", code: "agent_error", message: "Rate limited" }]);
  });

  it("falls back to a generic message when turn.failed carries none", () => {
    expect(parseCodexLine(json({ type: "turn.failed" }))).toEqual([
      { type: "error", code: "agent_error", message: "Agent turn failed" },
    ]);
    expect(parseCodexLine(json({ type: "turn.failed", error: { code: 3 } }))).toEqual([
      { type: "error", code: "agent_error", message: "Agent turn failed" },
    ]);
  });

  it("ignores bare error events, which Codex may recover from", () => {
    expect(parseCodexLine(json({ type: "error", message: "retrying" }))).toEqual([]);
  });

  it("skips malformed lines and unknown types", () => {
    expect(parseCodexLine("{broken")).toEqual([]);
    expect(parseCodexLine(json({ type: "thread.started", thread_id: "t" }))).toEqual([]);
  });
});

describe("parserFor", () => {
  it("selects the parser for each headless format", () => {
    expect(parserFor("claude-stream-json")).toBe(parseClaudeLine);
    expect(parserFor("codex-jsonl")).toBe(parseCodexLine);
  });
});
