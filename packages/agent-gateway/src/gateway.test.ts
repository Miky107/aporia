import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createAgentGateway } from "./gateway";
import type { AgentGateway, AgentId } from "./ports";
import { AGENT_REGISTRY } from "./registry";
import { acpGateway, cleanup, collect, headlessGateway, track, tempDir } from "./testing/helpers";

afterEach(cleanup);

const INVALID_CWD = "Working folder must be inside a granted folder";

/** A gateway whose agents are all reported missing, so only validation runs. */
function missingGateway(): AgentGateway {
  return track(
    createAgentGateway({ which: () => Promise.resolve(null), probe: () => Promise.resolve(null) }),
  );
}

describe("startSession validation", () => {
  it("rejects an unknown agent id", async () => {
    const root = await tempDir();
    await expect(
      missingGateway().startSession({
        agentId: "gpt" as AgentId,
        cwd: root,
        grants: { readFolders: [root] },
      }),
    ).rejects.toMatchObject({ code: "unknown_agent", message: "Unknown agent: gpt" });
  });

  it("reports a missing agent as not_available with its install hint", async () => {
    const root = await tempDir();
    const attempt = missingGateway().startSession({
      agentId: "claude-code",
      cwd: root,
      grants: { readFolders: [root] },
    });
    await expect(attempt).rejects.toMatchObject({ code: "not_available" });
    await expect(attempt).rejects.toThrow("Claude Code is not installed");
    await expect(attempt).rejects.toThrow(AGENT_REGISTRY["claude-code"].installHint);
  });
});

describe("startSession validation — working folders", () => {
  it("refuses a working folder outside every grant", async () => {
    const root = await tempDir();
    const outside = await tempDir();
    await expect(
      acpGateway("default").startSession({
        agentId: "claude-code",
        cwd: outside,
        grants: { readFolders: [root] },
      }),
    ).rejects.toMatchObject({ code: "invalid_request", message: INVALID_CWD });
  });

  it("refuses an empty grant list", async () => {
    const root = await tempDir();
    await expect(
      acpGateway("default").startSession({
        agentId: "claude-code",
        cwd: root,
        grants: { readFolders: [] },
      }),
    ).rejects.toMatchObject({ code: "invalid_request", message: INVALID_CWD });
  });

  it("refuses a relative working folder", async () => {
    await expect(
      acpGateway("default").startSession({
        agentId: "claude-code",
        cwd: "relative/dir",
        grants: { readFolders: [await tempDir()] },
      }),
    ).rejects.toMatchObject({ code: "invalid_request" });
  });

  it("refuses a relative or missing granted folder", async () => {
    const root = await tempDir();
    const gateway = acpGateway("default");
    await expect(
      gateway.startSession({
        agentId: "claude-code",
        cwd: root,
        grants: { readFolders: ["relative"] },
      }),
    ).rejects.toMatchObject({
      code: "invalid_request",
      message: "Granted folder must be an absolute path",
    });
    const missing = gateway.startSession({
      agentId: "claude-code",
      cwd: root,
      grants: { readFolders: [join(root, "missing")] },
    });
    await expect(missing).rejects.toMatchObject({ code: "invalid_request" });
    await expect(missing).rejects.toThrow("does not exist");
  });
});

describe("sessions", () => {
  it("opens a headless session and reports its transport", async () => {
    const root = await tempDir();
    const gateway = headlessGateway("codex-jsonl", "codex-ok");
    const started = await gateway.startSession({
      agentId: "codex",
      cwd: root,
      grants: { readFolders: [root] },
    });
    expect(started).toMatchObject({ agentId: "codex", transport: "headless" });
    await gateway.close(started.sessionId);
  });

  it("ignores closing unknown or already closed sessions", async () => {
    const root = await tempDir();
    const gateway = headlessGateway("codex-jsonl", "codex-ok");
    await expect(gateway.close("missing")).resolves.toBeUndefined();
    const started = await gateway.startSession({
      agentId: "codex",
      cwd: root,
      grants: { readFolders: [root] },
    });
    await gateway.close(started.sessionId);
    await expect(gateway.close(started.sessionId)).resolves.toBeUndefined();
  });

  it("rejects cancel and prompt for unknown sessions", async () => {
    const gateway = headlessGateway("codex-jsonl", "codex-ok");
    await expect(gateway.cancel("missing")).rejects.toMatchObject({
      code: "unknown_session",
      message: "Unknown session",
    });
    await expect(collect(gateway.prompt("missing", "x"))).rejects.toMatchObject({
      code: "unknown_session",
    });
  });

  it("closes every open session on shutdown", async () => {
    const root = await tempDir();
    const gateway = headlessGateway("codex-jsonl", "codex-ok");
    const first = await gateway.startSession({
      agentId: "codex",
      cwd: root,
      grants: { readFolders: [root] },
    });
    const second = await gateway.startSession({
      agentId: "codex",
      cwd: root,
      grants: { readFolders: [root] },
    });
    await gateway.shutdown();
    await expect(gateway.cancel(first.sessionId)).rejects.toMatchObject({
      code: "unknown_session",
    });
    await expect(gateway.cancel(second.sessionId)).rejects.toMatchObject({
      code: "unknown_session",
    });
  });
});

describe("detect", () => {
  it("reports availability through the injected lookup and probe", async () => {
    const gateway = createAgentGateway({
      which: (command) => Promise.resolve(command === "gemini" ? "/bin/gemini" : null),
      probe: () => Promise.resolve("0.9.0"),
    });
    const availability = await gateway.detect();
    const gemini = availability.find((agent) => agent.agentId === "gemini");
    expect(gemini).toMatchObject({
      available: true,
      transport: "acp",
      command: "/bin/gemini",
      version: "0.9.0",
    });
    expect(availability.filter((agent) => agent.available)).toHaveLength(1);
  });

  it("accepts a working folder nested inside a grant", async () => {
    const root = await tempDir();
    const nested = join(root, "project");
    await mkdir(nested);
    const gateway = acpGateway("default");
    const started = await gateway.startSession({
      agentId: "claude-code",
      cwd: nested,
      grants: { readFolders: [root] },
    });
    expect(started.transport).toBe("acp");
  });
});
