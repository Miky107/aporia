import { spawn } from "node:child_process";
import { MaterialRejected } from "../../application/materials/errors.js";
import { GIT_TIMEOUT_MS } from "../../application/materials/limits.js";

export interface CloneRequest {
  /** An https address that has already passed the materials URL checks. */
  readonly url: string;
  /** Branch or tag to check out. Omitted means the remote default. */
  readonly ref?: string;
  /** Directory that must not exist yet. git creates it. */
  readonly destination: string;
}

export interface CloneRunner {
  clone(request: CloneRequest): Promise<void>;
}

export interface GitCloneRunnerOptions {
  readonly gitBinary?: string;
  readonly timeoutMs?: number;
  /** Source of PATH only. Nothing else from the parent environment reaches git. */
  readonly baseEnv?: NodeJS.ProcessEnv;
}

/**
 * Arguments for a shallow, single-branch clone over https only. Protocol and hook settings come before `clone` so they
 * constrain the transfer itself. `--` ends option parsing, so the address is never read as a flag.
 */
export function buildCloneArgs(request: CloneRequest): string[] {
  const args = [
    "-c",
    "protocol.allow=never",
    "-c",
    "protocol.https.allow=always",
    "-c",
    "core.hooksPath=/dev/null",
    "clone",
    "--depth",
    "1",
    "--single-branch",
    "--no-tags",
    "--no-recurse-submodules",
  ];
  if (request.ref !== undefined) args.push("--branch", request.ref);
  args.push("--", request.url, request.destination);
  return args;
}

/** A clean environment: no credentials, no user or system git config, no prompts, no LFS smudge. */
export function buildCloneEnv(baseEnv: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return {
    PATH: baseEnv.PATH ?? "",
    GIT_TERMINAL_PROMPT: "0",
    GIT_LFS_SKIP_SMUDGE: "1",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
  };
}

/**
 * Runs git without a shell. The child gets its own process group, so the timeout kills git-remote-https as well and the
 * clone cannot hang on an open pipe. Failures are learner-facing and carry no git stderr.
 */
export function createGitCloneRunner(options: GitCloneRunnerOptions = {}): CloneRunner {
  const gitBinary = options.gitBinary ?? "git";
  const timeoutMs = options.timeoutMs ?? GIT_TIMEOUT_MS;
  const baseEnv = options.baseEnv ?? process.env;
  return {
    clone: (request) =>
      new Promise<void>((resolve, reject) => {
        const child = spawn(gitBinary, buildCloneArgs(request), {
          env: buildCloneEnv(baseEnv),
          shell: false,
          stdio: "ignore",
          detached: true,
        });
        let timedOut = false;
        const timer = setTimeout(() => {
          timedOut = true;
          killGroup(child.pid);
        }, timeoutMs);
        child.once("error", () => {
          clearTimeout(timer);
          reject(cloneFailed(false));
        });
        child.once("close", (code) => {
          clearTimeout(timer);
          if (code === 0) resolve();
          else reject(cloneFailed(timedOut));
        });
      }),
  };
}

function killGroup(pid: number | undefined): void {
  if (pid === undefined) return;
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    // The group already exited; nothing is left to kill.
  }
}

function cloneFailed(timedOut: boolean): MaterialRejected {
  return new MaterialRejected(
    "git-failed",
    timedOut ? "The repository took too long to clone." : "The repository could not be cloned.",
  );
}
