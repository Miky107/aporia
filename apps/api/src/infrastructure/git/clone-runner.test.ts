import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MaterialRejected } from "../../application/materials/errors.js";
import { buildCloneArgs, buildCloneEnv, createGitCloneRunner } from "./clone-runner.js";

const URL_UNDER_TEST = "https://example.com/acme/repo.git";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "clone-runner-test-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** Writes an executable shell script that stands in for git. */
async function fakeGit(body: string): Promise<string> {
  const path = join(dir, "git");
  await writeFile(path, `#!/bin/sh\n${body}\n`);
  await chmod(path, 0o755);
  return path;
}

async function rejectionOf(run: () => Promise<unknown>): Promise<MaterialRejected> {
  try {
    await run();
  } catch (error) {
    if (error instanceof MaterialRejected) return error;
    throw error;
  }
  throw new Error("expected a rejection");
}

describe("buildCloneArgs", () => {
  it("puts the protocol and hook settings before the clone subcommand", () => {
    const args = buildCloneArgs({ url: URL_UNDER_TEST, destination: "/tmp/x/repo" });
    expect(args.indexOf("clone")).toBeGreaterThan(args.indexOf("protocol.allow=never"));
    expect(args.indexOf("clone")).toBeGreaterThan(args.indexOf("core.hooksPath=/dev/null"));
    expect(args).toEqual(
      expect.arrayContaining([
        "protocol.https.allow=always",
        "--depth",
        "1",
        "--single-branch",
        "--no-tags",
        "--no-recurse-submodules",
      ]),
    );
  });

  it("ends option parsing before the address and destination", () => {
    const args = buildCloneArgs({ url: URL_UNDER_TEST, destination: "/tmp/x/repo" });
    expect(args.slice(-3)).toEqual(["--", URL_UNDER_TEST, "/tmp/x/repo"]);
  });

  it("adds --branch only when a ref is given", () => {
    const withRef = buildCloneArgs({
      url: URL_UNDER_TEST,
      ref: "v1.2",
      destination: "/tmp/x/repo",
    });
    const at = withRef.indexOf("--branch");
    expect(withRef.slice(at, at + 2)).toEqual(["--branch", "v1.2"]);
    expect(buildCloneArgs({ url: URL_UNDER_TEST, destination: "/tmp/x/repo" })).not.toContain(
      "--branch",
    );
  });
});

describe("buildCloneEnv", () => {
  it("keeps only PATH and the fixed git settings", () => {
    expect(buildCloneEnv({ PATH: "/usr/bin", SECRET_TOKEN: "leak", HOME: "/home/x" })).toEqual({
      PATH: "/usr/bin",
      GIT_TERMINAL_PROMPT: "0",
      GIT_LFS_SKIP_SMUDGE: "1",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: "/dev/null",
    });
  });
});

describe("createGitCloneRunner", () => {
  it("runs git with the built argv and without parent secrets in the environment", async () => {
    const argsFile = join(dir, "args.txt");
    const envFile = join(dir, "env.txt");
    const git = await fakeGit(`printf '%s\\n' "$@" > '${argsFile}'\nenv > '${envFile}'`);
    const destination = join(dir, "repo");
    const runner = createGitCloneRunner({
      gitBinary: git,
      baseEnv: { PATH: process.env.PATH ?? "/usr/bin:/bin", SECRET_TOKEN: "leak" },
    });

    await runner.clone({ url: URL_UNDER_TEST, destination });

    const argv = (await readFile(argsFile, "utf8")).trimEnd().split("\n");
    expect(argv).toEqual(buildCloneArgs({ url: URL_UNDER_TEST, destination }));
    const environment = await readFile(envFile, "utf8");
    expect(environment).not.toContain("SECRET_TOKEN");
    expect(environment).toContain("GIT_TERMINAL_PROMPT=0");
  });

  it("maps a non-zero exit to git-failed without exposing stderr", async () => {
    const git = await fakeGit("echo 'fatal: secret path /etc' >&2\nexit 3");
    const error = await rejectionOf(() =>
      createGitCloneRunner({ gitBinary: git }).clone({
        url: URL_UNDER_TEST,
        destination: join(dir, "repo"),
      }),
    );
    expect(error.code).toBe("git-failed");
    expect(error.message).not.toContain("secret");
  });

  it("kills a clone that exceeds the deadline and reports it as git-failed", async () => {
    const git = await fakeGit("sleep 30");
    const error = await rejectionOf(() =>
      createGitCloneRunner({ gitBinary: git, timeoutMs: 100 }).clone({
        url: URL_UNDER_TEST,
        destination: join(dir, "repo"),
      }),
    );
    expect(error.code).toBe("git-failed");
    expect(error.message).toContain("too long");
  });

  it("reports a missing git binary as git-failed", async () => {
    const error = await rejectionOf(() =>
      createGitCloneRunner({ gitBinary: join(dir, "no-such-git") }).clone({
        url: URL_UNDER_TEST,
        destination: join(dir, "repo"),
      }),
    );
    expect(error.code).toBe("git-failed");
  });
});
