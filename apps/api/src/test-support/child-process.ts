import { spawn, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

/** Starts a TypeScript entry point in a fresh Node process, with tsx loaded so the .ts sources run as they are. */
export function spawnTsChild(entry: URL, args: readonly string[]): ChildProcess {
  return spawn(process.execPath, ["--import", "tsx", fileURLToPath(entry), ...args], {
    stdio: ["ignore", "pipe", "pipe"],
  });
}

/** The child's stdout, one line at a time, until its stdout closes. */
export function linesOf(child: ChildProcess): AsyncIterable<string> {
  if (child.stdout === null) throw new Error("child was started without a stdout pipe");
  return createInterface({ input: child.stdout, crlfDelay: Infinity });
}

/** Collects stderr so a failing child explains itself in the assertion message. */
export function stderrOf(child: ChildProcess): () => string {
  let text = "";
  child.stderr?.on("data", (chunk: Buffer) => {
    text += chunk.toString("utf8");
  });
  return () => text;
}

/** Resolves once the child has exited, at once if it already has. */
export function exitOf(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    child.once("exit", () => {
      resolve();
    });
  });
}
