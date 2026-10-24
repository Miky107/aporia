// The declared version is shared by every distribution. APORIA_BUILD supports experimental builds;
// publication of a tagged release refuses an override that would change its version.
import { readFile } from "node:fs/promises";
import { join } from "node:path";

interface PackageInfo {
  readonly version: string;
}

/** Publication needs an exact version tag and no build-number override. */
export function assertReleaseIdentity(
  version: string,
  ref: string | undefined,
  build: string | undefined,
): void {
  if (ref !== `refs/tags/v${version}`)
    throw new Error(`publish ${version} only from refs/tags/v${version}`);
  if (withBuild(version, build) !== version)
    throw new Error("APORIA_BUILD must not change a tagged release version");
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
