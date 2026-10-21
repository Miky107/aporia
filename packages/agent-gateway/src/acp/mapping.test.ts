import type { SessionUpdate, ToolCall, ToolCallUpdate } from "@agentclientprotocol/sdk";
import { describe, expect, it } from "vitest";
import { mapSessionUpdate, mapToolKind, mapToolStatus } from "./mapping";

type AcpKind = Parameters<typeof mapToolKind>[0];
type AcpStatus = Parameters<typeof mapToolStatus>[0];
type CallKind = NonNullable<ToolCall["kind"]>;
type CallStatus = NonNullable<ToolCall["status"]>;
type UpdateStatus = NonNullable<ToolCallUpdate["status"]>;

describe("mapSessionUpdate text chunks", () => {
  it("maps text message and thought chunks", () => {
    const message: SessionUpdate = {
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: "Hi" },
    };
    const thought: SessionUpdate = {
      sessionUpdate: "agent_thought_chunk",
      content: { type: "text", text: "Hmm" },
    };
    expect(mapSessionUpdate(message)).toEqual({ type: "message_chunk", text: "Hi" });
    expect(mapSessionUpdate(thought)).toEqual({ type: "thought_chunk", text: "Hmm" });
  });

  it("ignores empty and non-text chunks", () => {
    const empty: SessionUpdate = {
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: "" },
    };
    const image: SessionUpdate = {
      sessionUpdate: "agent_message_chunk",
      content: { type: "image", data: "AAAA", mimeType: "image/png" },
    };
    const emptyThought: SessionUpdate = {
      sessionUpdate: "agent_thought_chunk",
      content: { type: "text", text: "" },
    };
    expect(mapSessionUpdate(empty)).toBeUndefined();
    expect(mapSessionUpdate(image)).toBeUndefined();
    expect(mapSessionUpdate(emptyThought)).toBeUndefined();
  });
});

describe("mapSessionUpdate tool calls", () => {
  it("maps a tool call with its kind and status", () => {
    const call: SessionUpdate = {
      sessionUpdate: "tool_call",
      toolCallId: "t1",
      title: "Read notes",
      kind: "read",
      status: "in_progress",
    };
    expect(mapSessionUpdate(call)).toEqual({
      type: "tool_call",
      id: "t1",
      title: "Read notes",
      kind: "read",
      status: "in_progress",
    });
  });

  it("defaults a tool call with no usable status to pending and an unknown kind to other", () => {
    const call = {
      sessionUpdate: "tool_call",
      toolCallId: "t2",
      title: "Mystery",
      kind: "teleport" as unknown as CallKind,
      status: "weird" as unknown as CallStatus,
    } satisfies SessionUpdate;
    expect(mapSessionUpdate(call)).toEqual({
      type: "tool_call",
      id: "t2",
      title: "Mystery",
      kind: "other",
      status: "pending",
    });
  });

  it("maps a tool call update with title and status when present", () => {
    const update: SessionUpdate = {
      sessionUpdate: "tool_call_update",
      toolCallId: "t1",
      title: "Read notes (done)",
      status: "completed",
    };
    expect(mapSessionUpdate(update)).toEqual({
      type: "tool_call_update",
      id: "t1",
      title: "Read notes (done)",
      status: "completed",
    });
  });

  it("omits title and status from an update that carries neither", () => {
    const update: SessionUpdate = { sessionUpdate: "tool_call_update", toolCallId: "t1" };
    expect(mapSessionUpdate(update)).toEqual({ type: "tool_call_update", id: "t1" });
  });

  it("drops an unrecognised tool call update status", () => {
    const update = {
      sessionUpdate: "tool_call_update",
      toolCallId: "t1",
      status: "bogus" as unknown as UpdateStatus,
    } satisfies SessionUpdate;
    expect(mapSessionUpdate(update)).toEqual({ type: "tool_call_update", id: "t1" });
  });
});

describe("mapSessionUpdate other updates", () => {
  it("maps plan entries", () => {
    const plan: SessionUpdate = {
      sessionUpdate: "plan",
      entries: [{ content: "Read the file", priority: "high", status: "pending" }],
    };
    expect(mapSessionUpdate(plan)).toEqual({
      type: "plan",
      entries: [{ content: "Read the file", priority: "high", status: "pending" }],
    });
  });

  it("returns undefined for updates the UI does not render", () => {
    const usage = { sessionUpdate: "usage_update", used: 1, size: 10 } as SessionUpdate;
    const echo: SessionUpdate = {
      sessionUpdate: "user_message_chunk",
      content: { type: "text", text: "echo" },
    };
    expect(mapSessionUpdate(usage)).toBeUndefined();
    expect(mapSessionUpdate(echo)).toBeUndefined();
  });
});

describe("mapToolKind and mapToolStatus", () => {
  it("passes known kinds through and maps missing or unknown kinds to other", () => {
    expect(mapToolKind("edit")).toBe("edit");
    expect(mapToolKind(null)).toBe("other");
    expect(mapToolKind(undefined)).toBe("other");
    expect(mapToolKind("teleport" as unknown as AcpKind)).toBe("other");
  });

  it("passes known statuses through and maps missing or unknown ones to undefined", () => {
    expect(mapToolStatus("failed")).toBe("failed");
    expect(mapToolStatus(null)).toBeUndefined();
    expect(mapToolStatus(undefined)).toBeUndefined();
    expect(mapToolStatus("weird" as unknown as AcpStatus)).toBeUndefined();
  });
});
