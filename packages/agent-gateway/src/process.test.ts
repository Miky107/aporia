import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";
import { describeExit, onExit, probeVersion, spawnAgentProcess, terminate } from "./process";
import { cleanup } from "./testing/helpers";

afterEach(cleanup);

const NODE = process.execPath;

function spawnNode(
  script: string,
  args: readonly string[] = [],
  env: NodeJS.ProcessEnv = {},
): ChildProcessWithoutNullStreams {
  return spawnAgentProcess({
    command: NODE,
    args: ["-e", script, ...args],
    cwd: process.cwd(),
    env,
  });
}

function captureStdout(child: ChildProcessWithoutNullStreams): Promise<string> {
  return new Promise((resolve) => {
    let output = "";
    child.stdout.on("data", (chunk: Buffer) => {
      output += chunk.toString("utf8");
    });
    child.once("close", () => {
      resolve(output);
    });
  });
}

function untilOutput(child: ChildProcessWithoutNullStreams, marker: string): Promise<void> {
  return new Promise((resolve) => {
    child.stdout.on("data", (chunk: Buffer) => {
      if (chunk.toString("utf8").includes(marker)) resolve();
    });
  });
}

describe("spawnAgentProcess", () => {
  it("passes arguments without a shell, so metacharacters stay literal", async () => {
    const child = spawnNode("process.stdout.write(process.argv[1] ?? '')", [
      "$(echo injected); rm -rf /",
    ]);
    await expect(captureStdout(child)).resolves.toBe("$(echo injected); rm -rf /");
  });

  it("passes only the environment it is given", async () => {
    const child = spawnNode(
      "process.stdout.write([process.env.AGENT_GW_TEST, process.env.HOME ?? 'unset'].join('|'))",
      [],
      { AGENT_GW_TEST: "visible" },
    );
    await expect(captureStdout(child)).resolves.toBe("visible|unset");
  });

  it("reports a missing command through onExit instead of throwing", async () => {
    const child = spawnAgentProcess({
      command: "/nonexistent/agent-binary",
      args: [],
      cwd: process.cwd(),
      env: {},
    });
    expect(child.pid).toBeUndefined();
    await expect(onExit(child)).resolves.toEqual({ code: null, signal: null });
  });
});

describe("onExit and terminate", () => {
  it("resolves with the exit code and no signal for a clean exit", async () => {
    const child = spawnNode("process.exit(0)");
    await expect(onExit(child)).resolves.toEqual({ code: 0, signal: null });
  });

  it("stops a running child with SIGTERM", async () => {
    const child = spawnNode("setInterval(() => {}, 1000)");
    await terminate(child, 2000);
    await expect(onExit(child)).resolves.toEqual({ code: null, signal: "SIGTERM" });
  });

  it("escalates to SIGKILL when the child ignores SIGTERM", async () => {
    const child = spawnNode(
      "process.on('SIGTERM', () => {}); process.stdout.write('ready\\n'); setInterval(() => {}, 1000);",
    );
    await untilOutput(child, "ready");
    await terminate(child, 100);
    await expect(onExit(child)).resolves.toEqual({ code: null, signal: "SIGKILL" });
  });

  it("returns at once for a child that already exited", async () => {
    const child = spawnNode("process.exit(0)");
    await onExit(child);
    await expect(terminate(child)).resolves.toBeUndefined();
  });
});

describe("describeExit", () => {
  it("names the exit code and signal", () => {
    expect(describeExit({ code: 0, signal: null })).toBe(
      "Agent process exited (code 0, signal none)",
    );
    expect(describeExit({ code: null, signal: "SIGKILL" })).toBe(
      "Agent process exited (code none, signal SIGKILL)",
    );
  });
});

describe("probeVersion", () => {
  it("returns the first non-empty stdout line on exit 0", async () => {
    await expect(probeVersion(NODE, ["-e", "console.log('v9.9.9\\nsecond line')"])).resolves.toBe(
      "v9.9.9",
    );
  });

  it("returns null for a non-zero exit", async () => {
    await expect(
      probeVersion(NODE, ["-e", "console.log('1.0'); process.exit(3)"]),
    ).resolves.toBeNull();
  });

  it("returns null when the first line is blank", async () => {
    await expect(probeVersion(NODE, ["-e", "console.log('')"])).resolves.toBeNull();
  });

  it("returns null when the command does not exist", async () => {
    await expect(probeVersion("/nonexistent/agent-binary", [])).resolves.toBeNull();
  });

  it("kills a probe that runs past its timeout and returns null", async () => {
    await expect(
      probeVersion(NODE, ["-e", "setInterval(() => {}, 1000)"], 200),
    ).resolves.toBeNull();
  });
});
