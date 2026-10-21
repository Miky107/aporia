import { spawn, type ChildProcess, type ChildProcessWithoutNullStreams } from "node:child_process";
import { buildChildEnv } from "./security/env";

export interface SpawnSpec {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
}

export interface ExitInfo {
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
}

/**
 * Spawns an agent without a shell. Stderr is discarded on purpose: agent-side
 * diagnostics may contain sensitive data and never become events.
 */
export function spawnAgentProcess(spec: SpawnSpec): ChildProcessWithoutNullStreams {
  const child = spawn(spec.command, [...spec.args], {
    cwd: spec.cwd,
    env: spec.env,
    shell: false,
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  child.stderr.resume();
  // Spawn and pipe failures surface through onExit(); these listeners only stop Node from crashing.
  child.on("error", () => undefined);
  child.stdin.on("error", () => undefined);
  return child;
}

export function describeExit(info: ExitInfo): string {
  const code = info.code === null ? "none" : String(info.code);
  const signal = info.signal ?? "none";
  return `Agent process exited (code ${code}, signal ${signal})`;
}

function hasExited(child: ChildProcess): boolean {
  return child.exitCode !== null || child.signalCode !== null || child.pid === undefined;
}

/** Resolves once the child exits, or immediately when it never started (spawn failure). */
export function onExit(child: ChildProcess): Promise<ExitInfo> {
  if (hasExited(child)) {
    return Promise.resolve({ code: child.exitCode, signal: child.signalCode });
  }
  return new Promise((resolve) => {
    child.once("exit", (code, signal) => {
      resolve({ code, signal });
    });
    child.once("error", () => {
      resolve({ code: child.exitCode, signal: child.signalCode });
    });
  });
}

/** SIGTERM, then SIGKILL after `graceMs`. Resolves after the child is gone. */
export async function terminate(child: ChildProcess, graceMs = 2000): Promise<void> {
  if (hasExited(child)) return;
  const exited = onExit(child);
  child.kill("SIGTERM");
  const timer = setTimeout(() => {
    child.kill("SIGKILL");
  }, graceMs);
  try {
    await exited;
  } finally {
    clearTimeout(timer);
  }
}

function firstLine(text: string): string | null {
  const line = text.split("\n")[0]?.trim();
  return line ? line : null;
}

/** Runs `command args` and returns the first stdout line on exit 0, or null. Never throws. */
export function probeVersion(
  command: string,
  args: readonly string[],
  timeoutMs = 5000,
): Promise<string | null> {
  return new Promise((resolve) => {
    const child = spawn(command, [...args], {
      env: buildChildEnv(process.env),
      shell: false,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });
    let output = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
    }, timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => {
      if (output.length < 512) output += chunk.toString("utf8");
    });
    child.once("error", () => {
      clearTimeout(timer);
      resolve(null);
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      resolve(code === 0 ? firstLine(output) : null);
    });
  });
}
