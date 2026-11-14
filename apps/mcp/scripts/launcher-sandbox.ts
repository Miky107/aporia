// A sandbox for the plugin launcher (launcher/aporia.sh): PATH holds only the system tools it needs plus fake uname,
// curl, gh and node, so every case runs the same on any machine and nothing touches the network. Shared by the
// launcher tests.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

export const VERSION = "1.2.3";
const LAUNCHER = join(import.meta.dirname, "..", "launcher", "aporia.sh");
const SYSTEM_TOOLS = [
  "sh",
  "awk",
  "cat",
  "dirname",
  "mkdir",
  "mktemp",
  "rm",
  "mv",
  "cp",
  "chmod",
  "gunzip",
  "gzip",
  "sed",
  "tr",
  "shasum",
  "sha256sum",
  "perl",
  "find",
  "touch",
  "sleep",
];
const PLATFORMS = ["darwin-arm64", "darwin-x64", "linux-x64", "linux-arm64"];
/** The default fake executable: prints its arguments. */
export const NATIVE = '#!/bin/sh\necho "native $*"\n';
/** The glibc loaders the Linux executables need, present in the sandbox's system root. */
export const LOADERS = ["lib64/ld-linux-x86-64.so.2", "lib/ld-linux-aarch64.so.1"];

/** Fake host tools: each obeys FAKE_* variables and logs its call to $LOG. */
const FAKES: Record<string, string> = {
  uname: `[ "$1" = -s ] && echo "\${FAKE_OS:-Darwin}" || echo "\${FAKE_ARCH:-arm64}"`,
  curl: `echo "curl $*" >>"$LOG"
[ -n "\${FAKE_CURL:-}" ] || exit 6
while [ $# -gt 0 ]; do [ "$1" = -o ] && out=$2; shift; done
cp "$FAKE_CURL" "$out"
[ -z "\${FAKE_CURL_HANG:-}" ] || exec sleep 30`,
  gh: `echo "gh $*" >>"$LOG"
[ -n "\${FAKE_GH:-}" ] || exit 1
while [ $# -gt 0 ]; do [ "$1" = -O ] && out=$2; shift; done
cp "$FAKE_GH" "$out"`,
  node: `[ "$1" = -e ] && { [ "\${FAKE_NODE_MAJOR:-22}" -ge 22 ]; exit $?; }
echo "node $*"`,
};

export interface Sandbox {
  readonly dir: string;
  readonly server: string;
  readonly tools: string;
  readonly data: string;
  readonly sysroot: string;
  readonly log: string;
  readonly goodArchive: string;
  readonly badArchive: string;
}

export interface Run {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

const sha = (bytes: Uint8Array | string): string =>
  createHash("sha256").update(bytes).digest("hex");

export function which(tool: string): string | undefined {
  const found = spawnSync("/bin/sh", ["-c", `command -v ${tool}`], { encoding: "utf8" });
  const path = found.stdout.trim();
  return found.status === 0 && path.startsWith("/") ? path : undefined;
}

export function writeTool(tools: string, name: string, body: string): void {
  writeFileSync(join(tools, name), `#!/bin/sh\n${body}\n`);
  chmodSync(join(tools, name), 0o755);
}

/** SHA256SUMS for every platform: the fake executable and its archive. */
function sumsFor(native: string, archive: Uint8Array): string {
  return PLATFORMS.flatMap((platform) => {
    const name = `aporia-v${VERSION}-${platform}`;
    return [`${sha(native)}  ${name}\n`, `${sha(archive)}  ${name}.gz\n`];
  }).join("");
}

/** A plugin whose release executable is the script `native`. */
export function makeSandbox(native = NATIVE): Sandbox {
  const dir = mkdtempSync(join(tmpdir(), "aporia-launcher-"));
  const box = {
    dir,
    server: join(dir, "plugin", "server"),
    tools: join(dir, "tools"),
    data: join(dir, "data"),
    sysroot: join(dir, "root"),
    log: join(dir, "calls.log"),
    goodArchive: join(dir, "good.gz"),
    badArchive: join(dir, "bad.gz"),
  };
  for (const path of [box.server, box.tools]) mkdirSync(path, { recursive: true });
  for (const loader of LOADERS) {
    mkdirSync(join(box.sysroot, loader, ".."), { recursive: true });
    writeFileSync(join(box.sysroot, loader), "");
  }
  for (const tool of SYSTEM_TOOLS) {
    const path = which(tool);
    if (path) symlinkSync(path, join(box.tools, tool));
  }
  for (const [name, body] of Object.entries(FAKES)) writeTool(box.tools, name, body);
  const archive = gzipSync(native);
  writeFileSync(box.goodArchive, archive);
  writeFileSync(box.badArchive, gzipSync("#!/bin/sh\necho tampered\n"));
  copyFileSync(LAUNCHER, join(box.server, "launch.sh"));
  writeFileSync(join(box.server, "VERSION"), `${VERSION}\n`);
  writeFileSync(join(box.server, "SHA256SUMS"), sumsFor(native, archive));
  writeFileSync(box.log, "");
  return box;
}

/** Removes Node from the sandbox, as on a machine that never installed it. */
export const withoutNode = (box: Sandbox): void => {
  rmSync(join(box.tools, "node"), { force: true });
};

/** The launcher's environment in `box`, plus `env`. */
export function launchEnv(box: Sandbox, env: Record<string, string> = {}): Record<string, string> {
  return {
    PATH: box.tools,
    HOME: box.dir,
    TMPDIR: box.dir,
    CLAUDE_PLUGIN_DATA: box.data,
    APORIA_RELEASE_BASE: "https://releases.invalid/download",
    APORIA_SYSROOT: box.sysroot,
    LOG: box.log,
    ...env,
  };
}

/** Runs the launcher to its end with `input` on stdin. */
export function launch(box: Sandbox, env: Record<string, string> = {}, input = ""): Run {
  const run = spawnSync("/bin/sh", [join(box.server, "launch.sh"), "--stdio"], {
    encoding: "utf8",
    input,
    env: launchEnv(box, env),
  });
  return { status: run.status, stdout: run.stdout.trim(), stderr: run.stderr };
}

export const cached = (box: Sandbox, platform = "darwin-arm64"): string =>
  join(box.data, "bin", VERSION, `aporia-v${VERSION}-${platform}`);
export const calls = (box: Sandbox): string[] =>
  readFileSync(box.log, "utf8").split("\n").filter(Boolean);
export const stderrLines = (run: Run): string[] => run.stderr.split("\n").filter(Boolean);
