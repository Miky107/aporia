// Places a Node binary where Tauri expects the `aporia-node` sidecar: src-tauri/binaries/aporia-node-<host triple>.
//
// Modes:
//   default (dev, check): unix gets a small exec wrapper that runs the real Node by absolute path. Package-manager
//     builds such as Homebrew's link libnode dynamically, so a plain copy cannot start from binaries/.
//     Windows copies node.exe, which is self-contained.
//   --release: requires APORIA_SIDECAR_NODE and copies that binary. It must be a self-contained Node build
//     (see README.md, "Sidecar packaging"). Shipping a wrapper would point at a path that does not exist on
//     the user's machine.
import { chmodSync, copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const binariesDir = join(here, "..", "src-tauri", "binaries");
const release = process.argv.includes("--release");

function hostTriple() {
  const out = execFileSync("rustc", ["-vV"], { encoding: "utf8" });
  const line = out.split("\n").find((entry) => entry.startsWith("host: "));
  if (line === undefined) throw new Error("rustc -vV did not report a host triple");
  return line.slice("host: ".length).trim();
}

function sourceBinary() {
  const pinned = process.env.APORIA_SIDECAR_NODE;
  if (pinned !== undefined && pinned.trim() !== "") return pinned.trim();
  if (release) {
    throw new Error(
      "release builds need APORIA_SIDECAR_NODE set to a self-contained Node binary (see README.md)",
    );
  }
  console.warn(
    "prepare-sidecar: APORIA_SIDECAR_NODE is unset; using the Node running this script. Development only.",
  );
  return process.execPath;
}

function shellQuote(value) {
  return `'${value.replaceAll("'", `'\\''`)}'`;
}

function writeSidecar(source, target) {
  if (process.platform === "win32" || release) {
    copyFileSync(source, target);
    return;
  }
  writeFileSync(target, `#!/bin/sh\nexec ${shellQuote(source)} "$@"\n`);
}

function main() {
  const source = sourceBinary();
  const exe = process.platform === "win32" ? ".exe" : "";
  const target = join(binariesDir, `aporia-node-${hostTriple()}${exe}`);
  mkdirSync(binariesDir, { recursive: true });
  // Remove first: overwriting a running executable in place can fail.
  rmSync(target, { force: true });
  writeSidecar(source, target);
  chmodSync(target, 0o755);
  const mode = release ? "copy" : "wrapper";
  console.log(`prepare-sidecar (${mode}): ${source} -> ${target}`);
}

main();
