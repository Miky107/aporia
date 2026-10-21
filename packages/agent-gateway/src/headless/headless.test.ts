import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { AgentEvent, AgentGateway, AgentId } from "../ports";
import {
  cleanup,
  collect,
  headlessGateway,
  lastEvent,
  messageText,
  tempDir,
} from "../testing/helpers";
import { HeadlessSession } from "./session";

afterEach(cleanup);

const TIMEOUTS = { handshakeMs: 1000, promptMs: 10_000, cancelGraceMs: 1000 };

async function start(
  gateway: AgentGateway,
  root: string,
  agentId: AgentId = "claude-code",
): Promise<string> {
  const started = await gateway.startSession({
    agentId,
    cwd: root,
    grants: { readFolders: [root] },
  });
  expect(started.transport).toBe("headless");
  return started.sessionId;
}

describe("headless claude stream-json", () => {
  it("streams thinking, text, tool use and results, then ends the turn", async () => {
    const root = await tempDir();
    const gateway = headlessGateway("claude-stream-json", "claude-ok");
    const sessionId = await start(gateway, root);

    const events = await collect(gateway.prompt(sessionId, "hi"));
    expect(messageText(events)).toBe("Hello from claude");
    expect(events).toContainEqual({ type: "thought_chunk", text: "plan" });
    expect(events).toContainEqual({
      type: "tool_call",
      id: "toolu_1",
      title: "Read",
      kind: "read",
      status: "in_progress",
    });
    expect(events).toContainEqual({ type: "tool_call_update", id: "toolu_1", status: "completed" });
    expect(lastEvent(events)).toEqual({ type: "done", stopReason: "end_turn" });
  });

  it("reports an error result as agent_error", async () => {
    const root = await tempDir();
    const gateway = headlessGateway("claude-stream-json", "claude-error");
    const sessionId = await start(gateway, root);

    const events = await collect(gateway.prompt(sessionId, "hi"));
    expect(lastEvent(events)).toEqual({
      type: "error",
      code: "agent_error",
      message: "Stopped early",
    });
  });

  it("reports a crash mid-turn as process_exited with the exit code", async () => {
    const root = await tempDir();
    const gateway = headlessGateway("claude-stream-json", "fail");
    const sessionId = await start(gateway, root);

    const events = await collect(gateway.prompt(sessionId, "hi"));
    expect(messageText(events)).toBe("partial");
    expect(lastEvent(events)).toEqual({
      type: "error",
      code: "process_exited",
      message: "Agent process exited (code 2, signal none)",
    });
  });

  it("skips malformed and unknown lines and keeps the good ones", async () => {
    const root = await tempDir();
    const gateway = headlessGateway("claude-stream-json", "garbage");
    const sessionId = await start(gateway, root);

    const events = await collect(gateway.prompt(sessionId, "hi"));
    expect(messageText(events)).toBe("still here");
    expect(lastEvent(events)).toEqual({ type: "done", stopReason: "end_turn" });
  });

  it("delivers the prompt on stdin", async () => {
    const root = await tempDir();
    const gateway = headlessGateway("claude-stream-json", "echo");
    const sessionId = await start(gateway, root);

    const events = await collect(gateway.prompt(sessionId, "  echo this back  "));
    expect(messageText(events)).toBe("echo this back");
  });
});

describe("headless codex jsonl", () => {
  it("maps command execution and the final message", async () => {
    const root = await tempDir();
    const gateway = headlessGateway("codex-jsonl", "codex-ok");
    const sessionId = await start(gateway, root, "codex");

    const events = await collect(gateway.prompt(sessionId, "list"));
    expect(messageText(events)).toBe("Listed files");
    expect(events).toContainEqual({
      type: "tool_call",
      id: "item_0",
      title: "Run command",
      kind: "execute",
      status: "in_progress",
    });
    expect(lastEvent(events)).toEqual({ type: "done", stopReason: "end_turn" });
  });

  it("marks a failed command and reports the turn failure", async () => {
    const root = await tempDir();
    const gateway = headlessGateway("codex-jsonl", "codex-failed");
    const sessionId = await start(gateway, root, "codex");

    const events = await collect(gateway.prompt(sessionId, "list"));
    expect(events).toContainEqual({ type: "tool_call_update", id: "item_0", status: "failed" });
    expect(lastEvent(events)).toEqual({
      type: "error",
      code: "agent_error",
      message: "Rate limited",
    });
  });
});

describe("headless turn control", () => {
  it("times out a turn that never finishes", async () => {
    const root = await tempDir();
    const gateway = headlessGateway("claude-stream-json", "hang", { timeouts: { promptMs: 3000 } });
    const sessionId = await start(gateway, root);

    const events = await collect(gateway.prompt(sessionId, "hi"));
    expect(messageText(events)).toBe("working");
    expect(lastEvent(events)).toEqual({
      type: "error",
      code: "timeout",
      message: "Prompt timed out after 3000 ms",
    });
  });

  it("cancels a running turn through gateway.cancel", async () => {
    const root = await tempDir();
    const gateway = headlessGateway("claude-stream-json", "hang");
    const sessionId = await start(gateway, root);

    const events: AgentEvent[] = [];
    for await (const event of gateway.prompt(sessionId, "hi")) {
      events.push(event);
      if (event.type === "message_chunk") await gateway.cancel(sessionId);
    }
    expect(lastEvent(events)).toEqual({ type: "done", stopReason: "cancelled" });
  });

  it("rejects a second prompt while a turn is running", async () => {
    const root = await tempDir();
    const gateway = headlessGateway("claude-stream-json", "hang");
    const sessionId = await start(gateway, root);
    const running = gateway.prompt(sessionId, "first")[Symbol.asyncIterator]();
    await expect(running.next()).resolves.toMatchObject({
      value: { type: "message_chunk", text: "working" },
    });

    await expect(collect(gateway.prompt(sessionId, "second"))).rejects.toMatchObject({
      code: "busy",
    });
    await gateway.cancel(sessionId);
    const rest = await collect({ [Symbol.asyncIterator]: () => running });
    expect(lastEvent(rest)).toEqual({ type: "done", stopReason: "cancelled" });
  });
});

describe("HeadlessSession directly", () => {
  it("reports a missing binary as spawn_failed", async () => {
    const root = await tempDir();
    const session = new HeadlessSession({
      format: "claude-stream-json",
      command: join(root, "no-such-agent"),
      args: [],
      cwd: root,
      env: {},
      timeouts: TIMEOUTS,
    });
    const events = await collect(session.prompt("hi"));
    expect(lastEvent(events)).toMatchObject({ type: "error", code: "spawn_failed" });
    await session.close();
  });

  it("refuses prompts once closed", async () => {
    const root = await tempDir();
    const session = new HeadlessSession({
      format: "codex-jsonl",
      command: process.execPath,
      args: [],
      cwd: root,
      env: {},
      timeouts: TIMEOUTS,
    });
    await session.close();
    const events = await collect(session.prompt("hi"));
    expect(lastEvent(events)).toMatchObject({
      type: "error",
      code: "process_exited",
      message: "Agent session has ended; start a new session",
    });
  });

  it("treats cancel with no running turn as a no-op", async () => {
    const root = await tempDir();
    const session = new HeadlessSession({
      format: "codex-jsonl",
      command: process.execPath,
      args: [],
      cwd: root,
      env: {},
      timeouts: TIMEOUTS,
    });
    await expect(session.cancel()).resolves.toBeUndefined();
    await session.close();
  });
});
