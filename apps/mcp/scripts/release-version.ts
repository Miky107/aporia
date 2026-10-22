// The version every distributable carries (Claude plugin, Codex plugin, MCPB). Hosts update an installed plugin only when
// its version changes, so a CI build replaces the patch number with its build number: package 0.1.0 built as run 42 ships
// as 0.1.42. A local build without APORIA_BUILD keeps the package version.
import { readFile } from "node:fs/promises";
import { join } from "node:path";

interface PackageInfo {
  readonly version: string;
}

/** `major.minor.<build>` when `build` is a positive integer, else `version` unchanged. O(1). */
export function withBuild(version: string, build: string | undefined): string {
  const n = Number(build);
  if (!Number.isInteger(n) || n <= 0) return version;
  const [major = "0", minor = "0"] = version.split(".");
  return `${major}.${minor}.${String(n)}`;
}

/** The release version of the package at `root`, with the CI build number from APORIA_BUILD. */
export async function releaseVersion(root: string): Promise<string> {
  const { version } = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as PackageInfo;
  return withBuild(version, process.env["APORIA_BUILD"]);
}
