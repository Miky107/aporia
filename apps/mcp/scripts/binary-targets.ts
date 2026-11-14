// What the single-file executables are: one per platform the plugin launcher (launcher/aporia.sh) recognizes, named
// so the launcher can derive the name from `uname`. Pure: scripts/build-binary.ts runs bun and writes the files.
import { createHash } from "node:crypto";

export interface Target {
  /** The launcher's platform name, `<os>-<arch>` with uname's values mapped (Darwin -> darwin, x86_64 -> x64). */
  readonly platform: string;
  /** Bun's `--target`. */
  readonly bun: string;
}

/** Every published platform. Windows is absent: the plugin launcher is POSIX sh, and Node runs the server there. */
export const TARGETS: readonly Target[] = [
  { platform: "darwin-arm64", bun: "bun-darwin-arm64" },
  { platform: "darwin-x64", bun: "bun-darwin-x64" },
  { platform: "linux-x64", bun: "bun-linux-x64" },
  { platform: "linux-arm64", bun: "bun-linux-arm64" },
];

/**
 * Runtime files embedded beside the server, relative to the mcpb stage: the package.json the server finds its root by,
 * the playbooks, the library scenes and dist/ (guidance and the widget). zod and resvg come from the bundle itself.
 */
export const EMBEDDED = ["package.json", "playbooks", "library", "dist"] as const;

/** The executable's file name; the release asset is this name plus `.gz`. O(1). */
export const binaryName = (version: string, target: Target): string =>
  `aporia-v${version}-${target.platform}`;

/** Targets selected by a comma-separated platform list, or all of them when it is empty. Unknown names throw. */
export function selectTargets(list: string | undefined): readonly Target[] {
  const wanted = (list ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
  if (wanted.length === 0) return TARGETS;
  return wanted.map((name) => {
    const target = TARGETS.find((t) => t.platform === name);
    if (!target)
      throw new Error(
        `unknown platform ${name}; known: ${TARGETS.map((t) => t.platform).join(", ")}`,
      );
    return target;
  });
}

/**
 * `bun build` arguments for one target. No `--minify`: minified, the MCP SDK's zod schemas start before zod does.
 * `--asset` keeps each path relative to the working directory (the mcpb stage), which is where the server looks.
 */
export function compileArgs(entry: string, target: Target, outfile: string): string[] {
  return [
    "build",
    "--compile",
    `--target=${target.bun}`,
    entry,
    ...EMBEDDED.flatMap((path) => ["--asset", path]),
    "--outfile",
    outfile,
  ];
}

/** Lowercase hex SHA-256. O(bytes). */
export const sha256 = (bytes: Uint8Array): string =>
  createHash("sha256").update(bytes).digest("hex");

/** `sha256sum` format, sorted by name so the file is stable. O(n log n). */
export function sumsText(entries: ReadonlyMap<string, string>): string {
  return [...entries]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, hash]) => `${hash}  ${name}\n`)
    .join("");
}
