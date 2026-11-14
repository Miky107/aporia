// The plugin launcher (launcher/aporia.sh) in a sandbox (launcher-sandbox.ts): downloads, checks, caching and the
// fallback to Node. The first start without Node is in launcher-first-start.test.ts.
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  cached,
  calls,
  launch,
  launchEnv,
  LOADERS,
  makeSandbox,
  NATIVE,
  stderrLines,
  VERSION,
  which,
  withoutNode,
  writeTool,
  type Sandbox,
} from "./launcher-sandbox.js";

let box: Sandbox;
beforeEach(() => {
  box = makeSandbox();
});
afterEach(() => {
  rmSync(box.dir, { recursive: true, force: true });
});

describe("plugin launcher: the executable", () => {
  // Without Node the launcher downloads before it starts; with Node it downloads in the background (below).
  beforeEach(() => {
    withoutNode(box);
  });

  it("downloads, checks and caches the executable on first start, then runs it", () => {
    const run = launch(box, { FAKE_CURL: box.goodArchive });
    expect(run).toMatchObject({ status: 0, stdout: "native --stdio", stderr: "" });
    expect(calls(box)).toEqual([
      expect.stringContaining(
        `https://releases.invalid/download/v${VERSION}/aporia-v${VERSION}-darwin-arm64.gz`,
      ),
    ]);
    expect(readFileSync(cached(box), "utf8")).toBe(NATIVE);
    expect(readdirSync(join(box.data, "bin", VERSION))).toEqual([
      `aporia-v${VERSION}-darwin-arm64`,
    ]);
  });

  it("runs a cached executable whose checksum matches without downloading", () => {
    launch(box, { FAKE_CURL: box.goodArchive });
    const run = launch(box);
    expect(run).toMatchObject({ status: 0, stdout: "native --stdio", stderr: "" });
    expect(calls(box)).toHaveLength(1);
  });

  it("replaces a cached executable that no longer matches its checksum", () => {
    launch(box, { FAKE_CURL: box.goodArchive });
    writeFileSync(cached(box), "#!/bin/sh\necho corrupted\n");
    const run = launch(box, { FAKE_CURL: box.goodArchive });
    expect(run.stdout).toBe("native --stdio");
    expect(calls(box)).toHaveLength(2);
  });

  it("names the executable after uname on Linux x86_64", () => {
    const run = launch(box, { FAKE_CURL: box.goodArchive, FAKE_OS: "Linux", FAKE_ARCH: "x86_64" });
    expect(run.stdout).toBe("native --stdio");
    expect(existsSync(cached(box, "linux-x64"))).toBe(true);
  });

  it("bounds curl on a host that drops packets well inside the 30 s MCP start timeout", () => {
    launch(box, { FAKE_CURL: box.goodArchive });
    const flag = (name: string): number => {
      const args = (calls(box)[0] ?? "").split(" ");
      return Number(args[args.indexOf(name) + 1]);
    };
    const attempts = flag("--retry") + 1;
    // curl waits one second before the first retry and doubles the pause after that.
    const worstSeconds = attempts * flag("--connect-timeout") + (2 ** (attempts - 1) - 1);
    expect(worstSeconds).toBeLessThanOrEqual(15);
  });

  it("uses an authenticated gh download when curl cannot reach the release", () => {
    const run = launch(box, { FAKE_GH: box.goodArchive });
    expect(run).toMatchObject({ status: 0, stdout: "native --stdio", stderr: "" });
    expect(calls(box).map((call) => call.split(" ")[0])).toEqual(["curl", "gh"]);
  });
});

describe("plugin launcher: first start with Node", () => {
  it("serves this session with Node at once and downloads the executable for the next start", () => {
    const first = launch(box, { FAKE_CURL: box.goodArchive });
    expect(first).toMatchObject({
      status: 0,
      stdout: `node ${box.server}/main.js --stdio`,
      stderr: "",
    });
    expect(readFileSync(cached(box), "utf8")).toBe(NATIVE);
    expect(launch(box).stdout).toBe("native --stdio");
    expect(calls(box)).toHaveLength(1);
  });

  it("never runs Node when APORIA_RUNTIME=executable", () => {
    const run = launch(box, { FAKE_CURL: box.goodArchive, APORIA_RUNTIME: "executable" });
    expect(run).toMatchObject({ status: 0, stdout: "native --stdio", stderr: "" });
  });
});

describe("plugin launcher: interrupted download", () => {
  it("leaves no partial file when the host stops the server mid-download", async () => {
    withoutNode(box);
    const child = spawn("/bin/sh", [join(box.server, "launch.sh")], {
      detached: true,
      stdio: "ignore",
      env: launchEnv(box, { FAKE_CURL: box.goodArchive, FAKE_CURL_HANG: "1" }),
    });
    const dir = join(box.data, "bin", VERSION);
    const partial = (): string[] => (existsSync(dir) ? readdirSync(dir) : []);
    for (let tries = 0; partial().length === 0 && tries < 100; tries++)
      await new Promise((resolve) => setTimeout(resolve, 50));
    expect(partial()).toHaveLength(1);
    const exited = new Promise((resolve) => child.on("exit", resolve));
    process.kill(-(child.pid ?? 0), "SIGTERM");
    await exited;
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(partial()).toEqual([]);
  });
});

describe("plugin launcher: hashing", () => {
  beforeEach(() => {
    withoutNode(box);
  });

  /** Replaces a sandbox tool with a wrapper that logs its name before running the real one. */
  const logged = (tool: string): void => {
    const real = which(tool);
    if (!real) throw new Error(`${tool} is required by this test`);
    rmSync(join(box.tools, tool), { force: true });
    writeTool(box.tools, tool, `echo ${tool} >>"$LOG"\nexec ${real} "$@"`);
  };

  it("hashes with sha256sum when it exists, the fast one, instead of Perl's shasum", () => {
    logged("sha256sum");
    logged("shasum");
    launch(box, { FAKE_CURL: box.goodArchive });
    const hashers = calls(box).filter((call) => !call.startsWith("curl"));
    expect(new Set(hashers)).toEqual(new Set(["sha256sum"]));
  });

  it("falls back to shasum where sha256sum is missing", () => {
    rmSync(join(box.tools, "sha256sum"), { force: true });
    logged("shasum");
    expect(launch(box, { FAKE_CURL: box.goodArchive }).stdout).toBe("native --stdio");
    expect(calls(box)).toContain("shasum");
  });
});

describe("plugin launcher: cached versions", () => {
  beforeEach(() => {
    withoutNode(box);
  });

  const DAY_MS = 86_400_000;
  /** Caches an executable of `version` whose directory was last used `days` ago. */
  const seed = (version: string, days: number): string => {
    const dir = join(box.data, "bin", version);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `aporia-v${version}-darwin-arm64`), NATIVE);
    const when = new Date(Date.now() - days * DAY_MS);
    utimesSync(dir, when, when);
    return dir;
  };

  it("removes versions unused for 30 days after installing a new one, keeping recent ones", () => {
    const stale = seed("1.2.1", 40);
    const recent = seed("1.2.2", 2);
    expect(launch(box, { FAKE_CURL: box.goodArchive }).stdout).toBe("native --stdio");
    expect(existsSync(stale)).toBe(false);
    expect(existsSync(recent)).toBe(true);
  });

  it("marks the running version as used on every start, so it is never stale while in use", () => {
    launch(box, { FAKE_CURL: box.goodArchive });
    const dir = seed(VERSION, 40);
    writeFileSync(cached(box), NATIVE);
    expect(launch(box).stdout).toBe("native --stdio");
    expect(Date.now() - statSync(dir).mtimeMs).toBeLessThan(DAY_MS);
  });
});

describe("plugin launcher: fallback to Node", () => {
  it("rejects a download with a bad checksum, keeps nothing, and runs the bundled server", () => {
    const run = launch(box, { FAKE_CURL: box.badArchive });
    expect(run.status).toBe(0);
    expect(run.stdout).toBe(`node ${box.server}/main.js --stdio`);
    expect(stderrLines(run)).toEqual([
      expect.stringMatching(/does not match its checksum; running the bundled server with Node$/),
    ]);
    expect(readdirSync(join(box.data, "bin", VERSION))).toEqual([]);
  });

  it("runs the bundled server offline, with one line on stderr", () => {
    const run = launch(box);
    expect(run.stdout).toBe(`node ${box.server}/main.js --stdio`);
    expect(stderrLines(run)).toEqual([
      expect.stringContaining(`cannot download aporia-v${VERSION}-darwin-arm64`),
    ]);
  });

  it("runs the bundled server on a platform without an executable", () => {
    const run = launch(box, { FAKE_OS: "FreeBSD", FAKE_CURL: box.goodArchive });
    expect(run.stdout).toBe(`node ${box.server}/main.js --stdio`);
    expect(stderrLines(run)).toEqual([expect.stringContaining("no executable for FreeBSD")]);
    expect(calls(box)).toEqual([]);
  });

  it.each([
    ["x86_64", "linux-x64", LOADERS[0]],
    ["aarch64", "linux-arm64", LOADERS[1]],
  ])(
    "runs the bundled server on a Linux %s without the glibc loader (musl, NixOS)",
    (arch, platform, loader) => {
      rmSync(join(box.sysroot, loader ?? ""));
      const env = { FAKE_OS: "Linux", FAKE_ARCH: arch, FAKE_CURL: box.goodArchive };
      const run = launch(box, env);
      expect(run.stdout).toBe(`node ${box.server}/main.js --stdio`);
      expect(stderrLines(run)).toEqual([
        expect.stringContaining(
          `the ${platform} executable needs glibc (/${loader ?? ""} is missing)`,
        ),
      ]);
      expect(calls(box)).toEqual([]);
    },
  );

  it("runs the bundled server when the plugin ships no checksums", () => {
    rmSync(join(box.server, "SHA256SUMS"));
    const run = launch(box, { FAKE_CURL: box.goodArchive });
    expect(run.stdout).toBe(`node ${box.server}/main.js --stdio`);
    expect(calls(box)).toEqual([]);
  });
});

describe("plugin launcher: nothing can run", () => {
  it.each([
    ["Node is missing", true],
    ["Node is older than 22", false],
  ])("fails with one stderr line and no stdout when offline and %s", (_, removeNode) => {
    if (removeNode) rmSync(join(box.tools, "node"));
    const run = launch(box, { FAKE_NODE_MAJOR: "20" });
    expect(run).toMatchObject({ status: 1, stdout: "" });
    expect(stderrLines(run)).toEqual([expect.stringMatching(/Node 22\+ is not installed/)]);
  });
});
