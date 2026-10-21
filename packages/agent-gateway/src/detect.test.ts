import { chmod, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultWhich, detectAgents, resolveCandidate, type Which } from "./detect";
import { AGENT_REGISTRY } from "./registry";
import { cleanup, tempDir } from "./testing/helpers";

afterEach(() => {
  vi.unstubAllEnvs();
  return cleanup();
});

/** A `which` that resolves only the commands in `available`, to a fake absolute path. */
function whichFor(available: Record<string, string>, calls: string[] = []): Which {
  return (command) => {
    calls.push(command);
    return Promise.resolve(available[command] ?? null);
  };
}

describe("detectAgents", () => {
  it("reports each agent with its first resolvable ACP candidate and probes only versioned commands", async () => {
    const probes: Array<readonly [string, readonly string[]]> = [];
    const results = await detectAgents(AGENT_REGISTRY, {
      which: whichFor({ npx: "/bin/npx", gemini: "/bin/gemini" }),
      probe: (command, args) => {
        probes.push([command, args]);
        return Promise.resolve("1.2.3");
      },
    });
    const byId = Object.fromEntries(results.map((result) => [result.agentId, result]));

    expect(byId["claude-code"]).toEqual({
      agentId: "claude-code",
      label: "Claude Code",
      available: true,
      transport: "acp",
      command: "/bin/npx",
    });
    expect(byId.codex).toMatchObject({ available: true, transport: "acp", command: "/bin/npx" });
    expect(byId.gemini).toMatchObject({
      available: true,
      transport: "acp",
      command: "/bin/gemini",
      version: "1.2.3",
    });
    expect(byId.copilot).toMatchObject({
      available: false,
      reason: "No launch command found on PATH",
      installHint: AGENT_REGISTRY.copilot.installHint,
    });
    expect(probes).toEqual([["/bin/gemini", ["--version"]]]);
  });
});

describe("detectAgents fallbacks", () => {
  it("falls back to the headless candidate when the ACP command is missing, trying ACP first", async () => {
    const calls: string[] = [];
    const results = await detectAgents(AGENT_REGISTRY, {
      which: whichFor({ claude: "/bin/claude" }, calls),
      probe: () => Promise.resolve("2.0.0"),
    });
    const claude = results.find((result) => result.agentId === "claude-code");

    expect(calls.indexOf("npx")).toBeLessThan(calls.indexOf("claude"));
    expect(claude).toEqual({
      agentId: "claude-code",
      label: "Claude Code",
      available: true,
      transport: "headless",
      command: "/bin/claude",
      version: "2.0.0",
    });
  });

  it("omits the version when the probe returns nothing", async () => {
    const results = await detectAgents(AGENT_REGISTRY, {
      which: whichFor({ gemini: "/bin/gemini" }),
      probe: () => Promise.resolve(null),
    });
    const gemini = results.find((result) => result.agentId === "gemini");
    expect(gemini).toBeDefined();
    expect(gemini).not.toHaveProperty("version");
  });

  it("reports every agent unavailable when nothing resolves", async () => {
    const results = await detectAgents(AGENT_REGISTRY, {
      which: whichFor({}),
      probe: () => Promise.resolve(null),
    });
    expect(results.every((result) => !result.available)).toBe(true);
    expect(results).toHaveLength(4);
  });
});

describe("resolveCandidate", () => {
  it("returns undefined when no candidate resolves", async () => {
    await expect(resolveCandidate(AGENT_REGISTRY.codex, whichFor({}))).resolves.toBeUndefined();
  });

  it("returns the first candidate whose command resolves, in registry order", async () => {
    const resolved = await resolveCandidate(
      AGENT_REGISTRY.codex,
      whichFor({ codex: "/bin/codex" }),
    );
    expect(resolved).toMatchObject({ command: "/bin/codex", candidate: { transport: "headless" } });
  });
});

describe("defaultWhich", () => {
  it("finds an executable on PATH, skipping empty and relative entries", async () => {
    const bin = await tempDir();
    const tool = join(bin, "fake-agent-cli");
    await writeFile(tool, "#!/bin/sh\n");
    await chmod(tool, 0o755);
    vi.stubEnv("PATH", ["", "relative-bin", bin].join(delimiter));
    await expect(defaultWhich("fake-agent-cli")).resolves.toBe(tool);
  });

  it("returns null for a file that is not executable or a command that is missing", async () => {
    const bin = await tempDir();
    await writeFile(join(bin, "plain"), "data");
    await chmod(join(bin, "plain"), 0o644);
    vi.stubEnv("PATH", bin);
    await expect(defaultWhich("plain")).resolves.toBeNull();
    await expect(defaultWhich("not-installed-anywhere")).resolves.toBeNull();
  });

  it("checks a command containing a slash directly", async () => {
    const bin = await tempDir();
    const tool = join(bin, "direct");
    await writeFile(tool, "#!/bin/sh\n");
    await chmod(tool, 0o755);
    await expect(defaultWhich(tool)).resolves.toBe(tool);
    await expect(defaultWhich(join(bin, "absent"))).resolves.toBeNull();
  });

  it("returns null when PATH is unset", async () => {
    vi.stubEnv("PATH", undefined);
    await expect(defaultWhich("anything")).resolves.toBeNull();
  });
});
