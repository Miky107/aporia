import { existsSync } from "node:fs";
import { symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { AgentEvent, AgentGateway } from "../ports";
import { acpGateway, cleanup, collect, lastEvent, messageText, tempDir } from "../testing/helpers";

afterEach(cleanup);

async function start(gateway: AgentGateway, root: string): Promise<string> {
  const started = await gateway.startSession({
    agentId: "claude-code",
    cwd: root,
    grants: { readFolders: [root] },
  });
  return started.sessionId;
}

describe("ACP handshake and prompt stream", () => {
  it("initializes, opens a session and streams the prompt events", async () => {
    const root = await tempDir();
    const gateway = acpGateway("default");
    const started = await gateway.startSession({
      agentId: "claude-code",
      cwd: root,
      grants: { readFolders: [root] },
    });
    expect(started).toMatchObject({ agentId: "claude-code", transport: "acp" });

    const events = await collect(gateway.prompt(started.sessionId, "hi"));
    expect(messageText(events)).toBe("Hello");
    expect(events).toContainEqual({ type: "thought_chunk", text: "thinking" });
    expect(events).toContainEqual({
      type: "tool_call",
      id: "tool-1",
      title: "Read notes",
      kind: "read",
      status: "pending",
    });
    expect(events).toContainEqual({ type: "tool_call_update", id: "tool-1", status: "completed" });
    expect(events.some((event) => event.type === "plan")).toBe(true);
    expect(lastEvent(events)).toEqual({ type: "done", stopReason: "end_turn" });
  });
});

describe("ACP permissions", () => {
  it("denies execute by default and allows a read inside the grant", async () => {
    const root = await tempDir();
    const file = join(root, "notes.txt");
    await writeFile(file, "x");
    const gateway = acpGateway("permission", [file]);
    const sessionId = await start(gateway, root);

    const events = await collect(gateway.prompt(sessionId, "go"));
    expect(messageText(events)).toContain("execute:selected:reject");
    expect(messageText(events)).toContain("read:selected:allow");
    expect(events.filter((event) => event.type === "permission_request")).toMatchObject([
      { kind: "execute", decision: "deny", optionId: "reject" },
      { kind: "read", decision: "allow", optionId: "allow" },
    ]);
  });

  it("uses a caller-supplied policy when one is given", async () => {
    const root = await tempDir();
    const file = join(root, "notes.txt");
    await writeFile(file, "x");
    const gateway = acpGateway("permission", [file], { policy: () => Promise.resolve("allow") });
    const sessionId = await start(gateway, root);

    const events = await collect(gateway.prompt(sessionId, "go"));
    expect(messageText(events)).toContain("execute:selected:allow");
  });
});

describe("ACP filesystem", () => {
  it("reads inside the grant and refuses outside paths, symlink escapes, writes and terminals", async () => {
    const root = await tempDir();
    const outsideDir = await tempDir();
    const inside = join(root, "inside.txt");
    const outside = join(outsideDir, "outside.txt");
    const link = join(root, "link.txt");
    const writeTarget = join(root, "written.txt");
    await writeFile(inside, "inside-content");
    await writeFile(outside, "secret");
    await symlink(outside, link);

    const gateway = acpGateway("fs", [inside, outside, writeTarget, link]);
    const sessionId = await start(gateway, root);
    const text = messageText(await collect(gateway.prompt(sessionId, "go")));

    expect(text).toContain("inside:inside-content");
    expect(text).toContain("outside:-32602");
    expect(text).toContain("link:-32602");
    expect(text).toContain("write:-32601");
    expect(text).toContain("terminal:-32601");
    expect(text).not.toContain("secret");
    expect(existsSync(writeTarget)).toBe(false);
  });
});

describe("ACP ordering", () => {
  it("keeps every chunk that arrives just before the prompt response", async () => {
    const root = await tempDir();
    const gateway = acpGateway("burst");
    const sessionId = await start(gateway, root);

    const events = await collect(gateway.prompt(sessionId, "go"));
    const expected = Array.from({ length: 200 }, (_, index) => `${String(index)},`).join("");
    expect(messageText(events)).toBe(expected);
    expect(lastEvent(events)).toEqual({ type: "done", stopReason: "end_turn" });
  });
});

describe("ACP cancellation", () => {
  it("cancels a running prompt through gateway.cancel", async () => {
    const root = await tempDir();
    const gateway = acpGateway("cancel");
    const sessionId = await start(gateway, root);

    const events: AgentEvent[] = [];
    for await (const event of gateway.prompt(sessionId, "go")) {
      events.push(event);
      if (event.type === "message_chunk") await gateway.cancel(sessionId);
    }
    expect(lastEvent(events)).toEqual({ type: "done", stopReason: "cancelled" });
  });

  it("cancels a running prompt when the caller aborts", async () => {
    const root = await tempDir();
    const gateway = acpGateway("cancel");
    const sessionId = await start(gateway, root);
    const controller = new AbortController();

    const events: AgentEvent[] = [];
    for await (const event of gateway.prompt(sessionId, "go", { signal: controller.signal })) {
      events.push(event);
      if (event.type === "message_chunk") controller.abort();
    }
    expect(lastEvent(events)).toEqual({ type: "done", stopReason: "cancelled" });
  });

  it("ends a stuck prompt as cancelled after the grace period", async () => {
    const root = await tempDir();
    const gateway = acpGateway("stuck", [], { timeouts: { cancelGraceMs: 100 } });
    const sessionId = await start(gateway, root);
    const controller = new AbortController();
    controller.abort();

    const events = await collect(gateway.prompt(sessionId, "go", { signal: controller.signal }));
    expect(events).toEqual([{ type: "done", stopReason: "cancelled" }]);
  });
});

describe("ACP failures", () => {
  it("reports a crash as a terminal process_exited error, then refuses further prompts", async () => {
    const root = await tempDir();
    const gateway = acpGateway("crash");
    const sessionId = await start(gateway, root);

    const events = await collect(gateway.prompt(sessionId, "go"));
    expect(lastEvent(events)).toEqual({
      type: "error",
      code: "process_exited",
      message: "Agent process exited (code 3, signal none)",
    });

    const later = await collect(gateway.prompt(sessionId, "again"));
    expect(lastEvent(later)).toMatchObject({ type: "error", code: "process_exited" });
  });

  it("times out a handshake that never answers", async () => {
    const root = await tempDir();
    const gateway = acpGateway("silent", [], { timeouts: { handshakeMs: 150 } });
    await expect(
      gateway.startSession({ agentId: "claude-code", cwd: root, grants: { readFolders: [root] } }),
    ).rejects.toMatchObject({ code: "timeout" });
  });

  it("rejects an agent that speaks another protocol version", async () => {
    const root = await tempDir();
    const gateway = acpGateway("badversion");
    const attempt = gateway.startSession({
      agentId: "claude-code",
      cwd: root,
      grants: { readFolders: [root] },
    });
    await expect(attempt).rejects.toMatchObject({ code: "protocol_error" });
    await expect(attempt).rejects.toThrow("99");
  });
});

describe("ACP session misuse", () => {
  it("rejects a second prompt while one is running", async () => {
    const root = await tempDir();
    const gateway = acpGateway("cancel");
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

  it("rejects unknown session ids", async () => {
    const gateway = acpGateway("default");
    await expect(gateway.cancel("missing")).rejects.toMatchObject({ code: "unknown_session" });
    await expect(collect(gateway.prompt("missing", "x"))).rejects.toMatchObject({
      code: "unknown_session",
    });
  });

  it("forgets a session once it is closed", async () => {
    const root = await tempDir();
    const gateway = acpGateway("default");
    const sessionId = await start(gateway, root);
    await gateway.close(sessionId);
    await expect(gateway.cancel(sessionId)).rejects.toMatchObject({ code: "unknown_session" });
  });
});

describe("ACP scripted turns", () => {
  it("echoes the prompt text it received inside one fenced JSON block", async () => {
    const root = await tempDir();
    const gateway = acpGateway("echo");
    const sessionId = await start(gateway, root);

    const events = await collect(gateway.prompt(sessionId, "say hi\nsecond line"));
    expect(messageText(events)).toContain('{"echoed":"say hi\\nsecond line"}');
    expect(lastEvent(events)).toEqual({ type: "done", stopReason: "end_turn" });
  });

  it("answers off-format on the first turn and in format on the second", async () => {
    const root = await tempDir();
    const gateway = acpGateway("invalid-then-echo");
    const sessionId = await start(gateway, root);

    const first = await collect(gateway.prompt(sessionId, "one"));
    expect(messageText(first)).toBe("I cannot put that in JSON.");
    const second = await collect(gateway.prompt(sessionId, "two"));
    expect(messageText(second)).toContain('{"echoed":"two"}');
  });

  it("crashes on the second turn of a session, after a clean first turn", async () => {
    const root = await tempDir();
    const gateway = acpGateway("crash-after-first");
    const sessionId = await start(gateway, root);

    const first = await collect(gateway.prompt(sessionId, "one"));
    expect(lastEvent(first)).toEqual({ type: "done", stopReason: "end_turn" });
    const second = await collect(gateway.prompt(sessionId, "two"));
    expect(lastEvent(second)).toMatchObject({ type: "error", code: "process_exited" });
  });
});
